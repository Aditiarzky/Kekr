import { HTTPException } from "hono/http-exception";
import { and, eq, sql } from "drizzle-orm";
import { classifyWebsite, normalizeName } from "@umkm-radar/shared";
import {
  claimNextJob,
  completeCoverage,
  completeOwnedJob,
  extendOwnedJob,
  failOwnedJob,
  findOwnedRunningJob,
  setCoverageStatus,
} from "../models/job.repository.js";
import { updateHeartbeat } from "../models/runner.repository.js";
import { findSettingValue } from "../models/setting.repository.js";
import type { Database } from "../db/index.js";
import { ADMIN_SETTING_DEFINITIONS } from "../util/setting-config.js";
import { coverage, coveragePlaces, places, regions } from "../db/schema.js";
import type { ScrapePlaceInput } from "./runner-results.schema.js";

const LEASE_KEY = "job.lease_seconds";
const leaseDefinition = ADMIN_SETTING_DEFINITIONS[LEASE_KEY];
const REGION_LEVEL_DISTRICT = 3;

export async function heartbeat(
  db: Database,
  runnerId: string,
  version?: string,
) {
  const now = currentTime();
  await updateHeartbeat(db, runnerId, version, now);
  return { server_time: now };
}

export async function claimJob(db: Database, runnerId: string) {
  const setting = await findSettingValue(db, LEASE_KEY);
  const leaseSeconds = parseLeaseSeconds(setting?.value);
  const now = currentTime();
  let invalidPayload = false;

  const job = await db.transaction(async (tx) => {
    const claimed = await claimNextJob(tx, runnerId, now, leaseSeconds);
    if (!claimed) return null;

    let payload: unknown;
    try {
      payload = JSON.parse(claimed.payload_json);
    } catch {
      invalidPayload = true;
      await failOwnedJob(
        tx,
        claimed.id,
        runnerId,
        false,
        "Payload job bukan JSON yang valid.",
        now,
      );
      if (claimed.coverage_id !== null) {
        await setCoverageStatus(tx, claimed.coverage_id, "failed");
      }
      return null;
    }

    if (claimed.coverage_id !== null) {
      await setCoverageStatus(tx, claimed.coverage_id, "running");
    }

    return {
      id: claimed.id,
      type: claimed.type,
      lease_expires_at: claimed.lease_expires_at,
      lease_seconds: leaseSeconds,
      attempts: claimed.attempts,
      payload,
    };
  });

  if (invalidPayload) {
    throw new HTTPException(500, { message: "Payload job tidak valid; job ditandai gagal." });
  }
  return job;
}

export async function extendJob(
  db: Database,
  id: number,
  runnerId: string,
  seconds: number,
) {
  const leaseExpiresAt = currentTime() + seconds;
  const result = await extendOwnedJob(db, id, runnerId, leaseExpiresAt);
  if (result.rowsAffected === 0) throw jobConflict();
  return { lease_expires_at: leaseExpiresAt };
}

export async function completeJob(
  db: Database,
  id: number,
  runnerId: string,
  resultCount: number,
) {
  const now = currentTime();
  return db.transaction(async (tx) => {
    const job = await findOwnedRunningJob(tx, id, runnerId);
    if (!job || job.type !== "scrape") throw jobConflict();

    let canonicalResultCount = resultCount;
    if (job.coverageId !== null) {
      const count = await tx.select({
        value: sql<number>`count(*)`,
      }).from(coveragePlaces)
        .where(eq(coveragePlaces.coverageId, job.coverageId))
        .get();
      canonicalResultCount = Number(count?.value ?? 0);
    }

    const result = await completeOwnedJob(
      tx,
      id,
      runnerId,
      canonicalResultCount,
      now,
    );
    if (result.rowsAffected === 0) throw jobConflict();

    if (job.coverageId !== null) {
      await completeCoverage(tx, job.coverageId, canonicalResultCount, now);
    }
    return { status: "done" as const, result_count: canonicalResultCount };
  });
}

export async function failJob(
  db: Database,
  id: number,
  runnerId: string,
  error: string,
  retryable: boolean,
) {
  const now = currentTime();
  return db.transaction(async (tx) => {
    const job = await findOwnedRunningJob(tx, id, runnerId);
    if (!job) throw jobConflict();

    const retry = retryable && job.attempts < job.maxAttempts;
    const result = await failOwnedJob(
      tx,
      id,
      runnerId,
      retry,
      error.slice(0, 2000),
      now,
    );
    if (result.rowsAffected === 0) throw jobConflict();

    if (job.coverageId !== null) {
      await setCoverageStatus(tx, job.coverageId, retry ? "queued" : "failed");
    }
    return { status: retry ? ("queued" as const) : ("failed" as const) };
  });
}

export async function ingestScrapeResults(
  db: Database,
  id: number,
  runnerId: string,
  submittedPlaces: ScrapePlaceInput[],
) {
  const now = currentTime();
  return db.transaction(async (tx) => {
    const job = await findOwnedRunningJob(tx, id, runnerId);
    if (!job || job.type !== "scrape" || job.coverageId === null) {
      throw jobConflict();
    }

    const coverageRow = await tx.select({
      regencyCode: coverage.regencyCode,
    }).from(coverage).where(eq(coverage.id, job.coverageId)).get();
    if (!coverageRow) throw jobConflict();

    const districtRows = await tx.select({
      code: regions.code,
      nameNorm: regions.nameNorm,
    }).from(regions).where(and(
      eq(regions.level, REGION_LEVEL_DISTRICT),
      eq(regions.parentCode, coverageRow.regencyCode),
    )).all();
    const districtsByName = new Map<string, string[]>();
    for (const district of districtRows) {
      const codes = districtsByName.get(district.nameNorm) ?? [];
      codes.push(district.code);
      districtsByName.set(district.nameNorm, codes);
    }

    const uniquePlaces = new Map<string, ScrapePlaceInput>();
    for (const place of submittedPlaces) uniquePlaces.set(place.place_id, place);

    for (const place of uniquePlaces.values()) {
      const matchingCodes = findDistrictCodes(place.borough, districtsByName);
      const regionMatch = matchingCodes.length === 1
        ? "matched"
        : matchingCodes.length > 1
          ? "review"
          : "unmatched";
      const regionCode = regionMatch === "matched" ? matchingCodes[0] : null;

      const savedPlace = await tx.insert(places).values({
        placeId: place.place_id,
        cid: place.cid ?? null,
        title: place.title,
        categoryRaw: place.category ?? null,
        address: place.address ?? null,
        boroughRaw: place.borough ?? null,
        regionCode,
        regencyCode: coverageRow.regencyCode,
        regionMatch,
        latitude: place.latitude ?? null,
        longitude: place.longitude ?? null,
        phone: place.phone ?? null,
        websiteRaw: place.website ?? null,
        websiteType: classifyWebsite(place.website),
        thumbnailUrl: place.thumbnail_url ?? null,
        reviewCount: place.review_count,
        reviewRating: place.review_rating ?? null,
        lastReviewAt: place.last_review_at ?? null,
        hasThumbnail: place.has_thumbnail ? 1 : 0,
        hasHours: place.has_hours ? 1 : 0,
        hasAbout: place.has_about ? 1 : 0,
        lastFetchedAt: now,
      }).onConflictDoUpdate({
        target: places.placeId,
        set: {
          cid: sql`excluded.cid`,
          title: sql`excluded.title`,
          categoryRaw: sql`excluded.category_raw`,
          address: sql`excluded.address`,
          boroughRaw: sql`excluded.borough_raw`,
          regionCode: sql`excluded.region_code`,
          regencyCode: sql`excluded.regency_code`,
          regionMatch: sql`excluded.region_match`,
          latitude: sql`excluded.latitude`,
          longitude: sql`excluded.longitude`,
          phone: sql`excluded.phone`,
          websiteRaw: sql`excluded.website_raw`,
          websiteType: sql`excluded.website_type`,
          thumbnailUrl: sql`excluded.thumbnail_url`,
          reviewCount: sql`excluded.review_count`,
          reviewRating: sql`excluded.review_rating`,
          lastReviewAt: sql`excluded.last_review_at`,
          hasThumbnail: sql`excluded.has_thumbnail`,
          hasHours: sql`excluded.has_hours`,
          hasAbout: sql`excluded.has_about`,
          lastFetchedAt: now,
        },
      }).returning({ id: places.id }).get();

      if (!savedPlace) throw new Error("Hasil upsert usaha tidak mengembalikan ID.");
      await tx.insert(coveragePlaces).values({
        coverageId: job.coverageId,
        placeId: savedPlace.id,
      }).onConflictDoNothing().run();
    }

    return {
      received: submittedPlaces.length,
      upserted: uniquePlaces.size,
    };
  });
}

function findDistrictCodes(
  borough: string | null | undefined,
  districtsByName: Map<string, string[]>,
): string[] {
  const foundCodes = new Set<string>();
  for (const part of (borough ?? "").split(",")) {
    const normalizedPart = normalizeName(part);
    if (!normalizedPart) continue;

    for (const [districtName, codes] of districtsByName) {
      if (
        normalizedPart === districtName ||
        normalizedPart.endsWith(` ${districtName}`)
      ) {
        for (const code of codes) foundCodes.add(code);
      }
    }
  }
  return [...foundCodes];
}

function currentTime(): number {
  return Math.floor(Date.now() / 1000);
}

function parseLeaseSeconds(value: string | undefined): number {
  if (value === undefined) return leaseDefinition.default;
  const parsed = Number(value);
  if (
    !Number.isSafeInteger(parsed) ||
    parsed < leaseDefinition.min ||
    parsed > leaseDefinition.max
  ) {
    throw new Error(
      `Setting ${LEASE_KEY} harus berupa bilangan bulat antara ${leaseDefinition.min} dan ${leaseDefinition.max}.`,
    );
  }
  return parsed;
}

function jobConflict(): HTTPException {
  return new HTTPException(409, {
    message: "Job bukan milik runner ini atau sudah tidak berjalan.",
  });
}
