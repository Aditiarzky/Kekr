import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { eq } from "drizzle-orm";
import * as schema from "../db/schema.js";
import {
  coverage,
  coveragePlaces,
  jobs,
  places,
  regions,
  runners,
} from "../db/schema.js";
import { requeueExpiredJobs } from "../models/job.repository.js";
import { claimJob } from "../services/runner.service.js";
import type { Database } from "../db/index.js";
import type { AppEnv } from "../types.js";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { runnerRoutes } from "./runner.routes.js";

const runnerId = "runner-integration";
const runnerToken = "integration-only-runner-token";

function createTestApp(db: Database) {
  const app = new Hono<AppEnv>();
  app.use("*", async (c, next) => {
    c.set("db", db);
    await next();
  });
  app.route("/api/runner", runnerRoutes);
  app.onError((error, c) => {
    if (error instanceof HTTPException) return c.json({ error: error.message }, error.status);
    console.error("Runner results integration error", error);
    return c.json({ error: "Terjadi kesalahan internal." }, 500);
  });
  return app;
}

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function requestHeaders(token = runnerToken) {
  return {
    Authorization: `Bearer ${token}`,
    "X-Runner-Id": runnerId,
    "Content-Type": "application/json",
  };
}

const placeResult = {
  place_id: "place-1",
  cid: "cid-1",
  title: "Warung Mayong",
  category: "Warung",
  address: "Jalan Mayong",
  borough: "Sawah, mayong raya indah, Kecamatan Mayong",
  latitude: -6.75,
  longitude: 110.78,
  phone: "08123456789",
  website: "https://instagram.com/warung",
  thumbnail_url: "https://images.example.test/place.jpg",
  review_count: 7,
  review_rating: 4.5,
  last_review_at: 1_735_789_445,
  has_thumbnail: true,
  has_hours: true,
  has_about: false,
};

describe("runner scrape results integration", () => {
  let client: ReturnType<typeof createClient>;
  let db: Database;
  let app: Hono<AppEnv>;

  beforeEach(async () => {
    client = createClient({ url: "file::memory:" });
    const memoryDb = drizzle(client, { schema });
    // libsql reconnects to an empty database when file::memory: opens a transaction.
    db = new Proxy(memoryDb, {
      get(target, property, receiver) {
        if (property === "transaction") {
          return <T>(callback: (tx: typeof memoryDb) => Promise<T>) => callback(target);
        }
        return Reflect.get(target, property, receiver);
      },
    });
    await client.executeMultiple(`
      CREATE TABLE runners (
        id TEXT PRIMARY KEY,
        token_hash TEXT NOT NULL,
        version TEXT,
        last_seen_at INTEGER,
        created_at INTEGER NOT NULL DEFAULT (unixepoch())
      );
      CREATE TABLE categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        query_template TEXT NOT NULL,
        freshness_group TEXT NOT NULL DEFAULT 'default',
        is_active INTEGER NOT NULL DEFAULT 1
      );
      INSERT INTO categories (id, slug, name, query_template)
      VALUES (1, 'existing-test-category', 'Existing category', 'test query');
      CREATE TABLE settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        description TEXT,
        updated_at INTEGER NOT NULL DEFAULT (unixepoch())
      );
      CREATE TABLE regions (
        code TEXT PRIMARY KEY,
        level INTEGER NOT NULL,
        parent_code TEXT,
        name TEXT NOT NULL,
        name_norm TEXT NOT NULL,
        kind TEXT
      );
      CREATE TABLE coverage (
        id INTEGER PRIMARY KEY,
        category_id INTEGER NOT NULL,
        region_code TEXT NOT NULL,
        regency_code TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'queued',
        last_fetched_at INTEGER,
        result_count INTEGER,
        created_at INTEGER NOT NULL DEFAULT (unixepoch())
      );
      CREATE TABLE jobs (
        id INTEGER PRIMARY KEY,
        type TEXT NOT NULL,
        coverage_id INTEGER,
        payload_json TEXT NOT NULL DEFAULT '{}',
        status TEXT NOT NULL DEFAULT 'queued',
        priority INTEGER NOT NULL DEFAULT 0,
        requested_by INTEGER,
        attempts INTEGER NOT NULL DEFAULT 0,
        max_attempts INTEGER NOT NULL DEFAULT 3,
        runner_id TEXT,
        lease_expires_at INTEGER,
        error TEXT,
        result_count INTEGER,
        created_at INTEGER NOT NULL DEFAULT (unixepoch()),
        started_at INTEGER,
        finished_at INTEGER
      );
      CREATE TABLE places (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        place_id TEXT NOT NULL UNIQUE,
        cid TEXT,
        title TEXT NOT NULL,
        category_raw TEXT,
        address TEXT,
        borough_raw TEXT,
        region_code TEXT,
        regency_code TEXT,
        region_match TEXT NOT NULL DEFAULT 'unmatched',
        latitude REAL,
        longitude REAL,
        phone TEXT,
        website_raw TEXT,
        website_type TEXT NOT NULL DEFAULT 'none',
        thumbnail_url TEXT,
        review_count INTEGER NOT NULL DEFAULT 0,
        review_rating REAL,
        last_review_at INTEGER,
        has_thumbnail INTEGER NOT NULL DEFAULT 0,
        has_hours INTEGER NOT NULL DEFAULT 0,
        has_about INTEGER NOT NULL DEFAULT 0,
        raw_json TEXT,
        first_seen_at INTEGER NOT NULL DEFAULT (unixepoch()),
        last_fetched_at INTEGER NOT NULL DEFAULT (unixepoch())
      );
      CREATE TABLE coverage_places (
        coverage_id INTEGER NOT NULL,
        place_id INTEGER NOT NULL,
        PRIMARY KEY (coverage_id, place_id)
      );
      CREATE TABLE user_place_watches (
        user_id INTEGER NOT NULL,
        place_id INTEGER NOT NULL,
        created_at INTEGER NOT NULL DEFAULT (unixepoch()),
        PRIMARY KEY (user_id, place_id)
      );
      CREATE TABLE enrichment (
        place_id INTEGER PRIMARY KEY,
        website_status TEXT NOT NULL DEFAULT 'unchecked',
        instagram_url TEXT,
        facebook_url TEXT,
        tiktok_url TEXT,
        whatsapp TEXT,
        marketplace_json TEXT,
        detection_source TEXT,
        confidence REAL,
        needs_review INTEGER NOT NULL DEFAULT 0,
        enriched_at INTEGER
      );
      CREATE TABLE scores (
        place_id INTEGER PRIMARY KEY,
        score_version INTEGER NOT NULL,
        computed_at INTEGER NOT NULL,
        skor_online INTEGER NOT NULL,
        skor_kontak INTEGER NOT NULL,
        skor_profil INTEGER NOT NULL,
        skor_reputasi INTEGER NOT NULL,
        skor_total INTEGER NOT NULL,
        tingkatan TEXT NOT NULL,
        peluang INTEGER NOT NULL,
        breakdown_json TEXT
      );
    `);

    await db.insert(runners).values({
      id: runnerId,
      tokenHash: await hashToken(runnerToken),
    });
    await db.insert(regions).values([
      { code: "3201", level: 2, parentCode: null, name: "Jepara", nameNorm: "jepara" },
      { code: "3201010", level: 3, parentCode: "3201", name: "Mayong", nameNorm: "mayong" },
      { code: "3201020", level: 3, parentCode: "3201", name: "Batealit", nameNorm: "batealit" },
    ]);
    await db.insert(coverage).values({
      id: 1,
      categoryId: 1,
      regionCode: "3201010",
      regencyCode: "3201",
      status: "running",
    });
    await db.insert(coverage).values({
      id: 2,
      categoryId: 1,
      regionCode: "3201020",
      regencyCode: "3201",
      status: "done",
    });
    await db.insert(jobs).values([
      {
        id: 1,
        type: "scrape",
        coverageId: 1,
        status: "running",
        runnerId,
        attempts: 1,
      },
      {
        id: 2,
        type: "scrape",
        coverageId: 1,
        status: "running",
        runnerId: "another-runner",
        attempts: 1,
      },
      {
        id: 3,
        type: "enrich",
        coverageId: 1,
        status: "running",
        runnerId,
        attempts: 1,
      },
    ]);
    app = createTestApp(db);
  });

  afterEach(async () => {
    await client.close();
  });

  it("returns an empty queue cleanly and claims a queued scrape job", async () => {
    const emptyQueue = await app.request("/api/runner/jobs/claim", {
      method: "POST",
      headers: requestHeaders(),
      body: "{}",
    });
    expect(emptyQueue.status).toBe(204);

    const seedSql = await readFile(
      new URL("../../../../../seed/runner-s4-01-fixture.sql", import.meta.url),
      "utf8",
    );
    await client.executeMultiple(seedSql);
    await client.executeMultiple(seedSql);
    const seededJobs = await db.select().from(jobs).all();
    const fixtureJob = seededJobs.find((job) => job.payloadJson.includes(
      "s4-01-mayong-kelontong",
    ));
    expect(seededJobs).toHaveLength(4);
    if (!fixtureJob) throw new Error("Seed fixture job tidak dibuat.");
    expect(fixtureJob).toMatchObject({
      type: "scrape",
      status: "queued",
      maxAttempts: 1,
      payloadJson: JSON.stringify({
        version: 1,
        query: "toko kelontong di Mayong, Jepara",
        lang: "id",
        depth: 1,
        fixture_id: "s4-01-mayong-kelontong",
      }),
    });

    const claimedResponse = await app.request("/api/runner/jobs/claim", {
      method: "POST",
      headers: requestHeaders(),
      body: "{}",
    });
    expect(claimedResponse.status).toBe(200);
    const responseBody = await claimedResponse.json() as {
      job: {
        id: number;
        type: string;
        lease_seconds: number;
        attempts: number;
        payload: unknown;
      };
    };
    expect(responseBody.job).toMatchObject({
      id: fixtureJob.id,
      type: "scrape",
      lease_seconds: 900,
      attempts: 1,
      payload: {
        version: 1,
        query: "toko kelontong di Mayong, Jepara",
        lang: "id",
        depth: 1,
        fixture_id: "s4-01-mayong-kelontong",
      },
    });
    expect(await db.select().from(jobs).where(eq(jobs.id, fixtureJob.id)).get()).toMatchObject({
      status: "running",
      runnerId,
    });

    const cleanupSql = await readFile(
      new URL("../../../../../seed/runner-s4-01-cleanup.sql", import.meta.url),
      "utf8",
    );
    await client.executeMultiple(cleanupSql);
    expect(await db.select().from(jobs).all()).toHaveLength(4);

    await db.update(jobs)
      .set({ status: "failed" })
      .where(eq(jobs.id, fixtureJob.id))
      .run();
    await client.executeMultiple(cleanupSql);
    expect(await db.select().from(jobs).all()).toHaveLength(3);
    expect(await db.select().from(coverage).all()).toHaveLength(2);
    expect(await db.select().from(schema.categories).all()).toHaveLength(1);
  });

  it("marks malformed queued payloads failed instead of leaving them running", async () => {
    await db.insert(jobs).values({
      id: 4,
      type: "scrape",
      payloadJson: "{invalid-json",
      status: "queued",
    }).run();

    const response = await app.request("/api/runner/jobs/claim", {
      method: "POST",
      headers: requestHeaders(),
      body: "{}",
    });

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: "Payload job tidak valid; job ditandai gagal.",
    });
    expect(await db.select().from(jobs).where(eq(jobs.id, 4)).get()).toMatchObject({
      status: "failed",
      runnerId: null,
      error: "Payload job bukan JSON yang valid.",
    });
  });

  it("completes scrape jobs with coverage result counts and rejects duplicate completion", async () => {
    const savedPlaces = await db.insert(places).values([
      { placeId: "complete-place-1", title: "Usaha satu" },
      { placeId: "complete-place-2", title: "Usaha dua" },
    ]).returning({ id: places.id }).all();
    await db.insert(coveragePlaces).values(
      savedPlaces.map((place) => ({ coverageId: 1, placeId: place.id })),
    ).run();
    await db.update(jobs).set({ leaseExpiresAt: 1_800_000_000 })
      .where(eq(jobs.id, 1)).run();

    const response = await app.request("/api/runner/jobs/1/complete", {
      method: "POST",
      headers: requestHeaders(),
      body: JSON.stringify({ result_count: 999 }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "done", result_count: 2 });
    const completedJob = await db.select().from(jobs).where(eq(jobs.id, 1)).get();
    expect(completedJob).toMatchObject({
      status: "done",
      resultCount: 2,
      runnerId,
      leaseExpiresAt: null,
    });
    expect(completedJob?.finishedAt).toEqual(expect.any(Number));
    const completedCoverage = await db.select().from(coverage)
      .where(eq(coverage.id, 1)).get();
    expect(completedCoverage).toMatchObject({
      status: "done",
      resultCount: 2,
    });
    expect(completedCoverage?.lastFetchedAt).toEqual(expect.any(Number));

    const duplicate = await app.request("/api/runner/jobs/1/complete", {
      method: "POST",
      headers: requestHeaders(),
      body: JSON.stringify({ result_count: 2 }),
    });
    const wrongOwner = await app.request("/api/runner/jobs/2/complete", {
      method: "POST",
      headers: requestHeaders(),
      body: JSON.stringify({ result_count: 0 }),
    });
    expect(duplicate.status).toBe(409);
    expect(wrongOwner.status).toBe(409);
    expect(await db.select().from(coverage).where(eq(coverage.id, 1)).get())
      .toMatchObject({ status: "done", resultCount: 2 });
  });

  it("requeues retryable failures and marks exhausted failures terminal", async () => {
    const retry = await app.request("/api/runner/jobs/1/fail", {
      method: "POST",
      headers: requestHeaders(),
      body: JSON.stringify({ error: "temporary", retryable: true }),
    });
    expect(retry.status).toBe(200);
    expect(await retry.json()).toEqual({ status: "queued" });
    expect(await db.select().from(jobs).where(eq(jobs.id, 1)).get()).toMatchObject({
      status: "queued",
      runnerId: null,
      leaseExpiresAt: null,
      finishedAt: null,
      error: "temporary",
    });
    expect(await db.select().from(coverage).where(eq(coverage.id, 1)).get())
      .toMatchObject({ status: "queued" });

    await db.update(jobs).set({
      status: "running",
      attempts: 3,
      runnerId,
      leaseExpiresAt: 1_800_000_000,
    }).where(eq(jobs.id, 1)).run();
    await db.update(coverage).set({ status: "running" })
      .where(eq(coverage.id, 1)).run();

    const exhausted = await app.request("/api/runner/jobs/1/fail", {
      method: "POST",
      headers: requestHeaders(),
      body: JSON.stringify({ error: "still failing", retryable: true }),
    });
    expect(exhausted.status).toBe(200);
    expect(await exhausted.json()).toEqual({ status: "failed" });
    expect(await db.select().from(jobs).where(eq(jobs.id, 1)).get()).toMatchObject({
      status: "failed",
      runnerId: null,
      leaseExpiresAt: null,
      error: "still failing",
    });
    expect((await db.select().from(jobs).where(eq(jobs.id, 1)).get())?.finishedAt)
      .toEqual(expect.any(Number));
    expect(await db.select().from(coverage).where(eq(coverage.id, 1)).get())
      .toMatchObject({ status: "failed" });

    const duplicate = await app.request("/api/runner/jobs/1/fail", {
      method: "POST",
      headers: requestHeaders(),
      body: JSON.stringify({ error: "late failure", retryable: true }),
    });
    expect(duplicate.status).toBe(409);
  });

  it("requeues expired leases until attempts are exhausted and syncs coverage", async () => {
    await db.insert(jobs).values([
      {
        id: 4,
        type: "scrape",
        coverageId: 1,
        status: "running",
        attempts: 1,
        maxAttempts: 3,
        runnerId,
        leaseExpiresAt: 99,
      },
      {
        id: 5,
        type: "scrape",
        coverageId: 2,
        status: "running",
        attempts: 3,
        maxAttempts: 3,
        runnerId,
        leaseExpiresAt: 99,
      },
    ]).run();
    await db.update(coverage).set({ status: "running" })
      .where(eq(coverage.id, 2)).run();

    await requeueExpiredJobs(db, 100);

    expect(await db.select().from(jobs).where(eq(jobs.id, 4)).get()).toMatchObject({
      status: "queued",
      runnerId: null,
      leaseExpiresAt: null,
      finishedAt: null,
      error: "Lease job kedaluwarsa",
    });
    expect(await db.select().from(jobs).where(eq(jobs.id, 5)).get()).toMatchObject({
      status: "failed",
      runnerId: null,
      leaseExpiresAt: null,
      error: "Lease job kedaluwarsa",
      finishedAt: 100,
    });
    expect(await db.select().from(coverage).where(eq(coverage.id, 1)).get())
      .toMatchObject({ status: "queued" });
    expect(await db.select().from(coverage).where(eq(coverage.id, 2)).get())
      .toMatchObject({ status: "failed" });
  });

  it("allows only one concurrent runner to claim a queued job", async () => {
    await db.insert(jobs).values({
      id: 4,
      type: "scrape",
      coverageId: 1,
      payloadJson: JSON.stringify({ query: "warung di Mayong" }),
      status: "queued",
    }).run();

    const claims = await Promise.all([
      claimJob(db, "runner-one"),
      claimJob(db, "runner-two"),
    ]);

    expect(claims.filter((job) => job !== null)).toHaveLength(1);
    expect(await db.select().from(jobs).where(eq(jobs.id, 4)).get()).toMatchObject({
      status: "running",
      attempts: 1,
    });
    expect(["runner-one", "runner-two"]).toContain(
      (await db.select().from(jobs).where(eq(jobs.id, 4)).get())?.runnerId,
    );
  });

  it("marks ambiguous and unmatched districts without guessing", async () => {
    await db.insert(regions).values({
      code: "3201030",
      level: 3,
      parentCode: "3201",
      name: "Mayong",
      nameNorm: "mayong",
    });
    const response = await app.request("/api/runner/jobs/1/results", {
      method: "POST",
      headers: requestHeaders(),
      body: JSON.stringify({
        places: [
          { ...placeResult, place_id: "place-ambiguous", borough: "Kecamatan Mayong" },
          { ...placeResult, place_id: "place-unmatched", borough: "Kecamatan Tidak Ada" },
        ],
      }),
    });

    expect(response.status).toBe(200);
    const savedPlaces = await db.select().from(places).all();
    expect(savedPlaces.find((place) => place.placeId === "place-ambiguous")).toMatchObject({
      regionCode: null,
      regionMatch: "review",
    });
    expect(savedPlaces.find((place) => place.placeId === "place-unmatched")).toMatchObject({
      regionCode: null,
      regionMatch: "unmatched",
    });
  });

  it("upserts places and coverage links idempotently and derives server-owned fields", async () => {
    const existing = await db.insert(places).values({
      placeId: placeResult.place_id,
      title: "Nama sebelum scrape",
      reviewCount: 1,
    }).returning({ id: places.id }).get();
    if (!existing) throw new Error("Fixture place tidak berhasil dibuat.");

    await db.insert(schema.enrichment).values({
      placeId: existing.id,
      websiteStatus: "alive",
      instagramUrl: "https://instagram.com/warung",
      detectionSource: "manual",
      confidence: 0.9,
      enrichedAt: 1_700_000_000,
    }).run();
    await db.insert(schema.scores).values({
      placeId: existing.id,
      scoreVersion: 1,
      computedAt: 1_700_000_000,
      skorOnline: 10,
      skorKontak: 20,
      skorProfil: 30,
      skorReputasi: 40,
      skorTotal: 60,
      tingkatan: "berkembang",
      peluang: 70,
      breakdownJson: '{"source":"test"}',
    }).run();
    await db.insert(schema.userPlaceWatches).values({
      userId: 7,
      placeId: existing.id,
    }).run();
    await db.insert(coveragePlaces).values({
      coverageId: 2,
      placeId: existing.id,
    }).run();

    const body = JSON.stringify({ places: [placeResult, placeResult] });
    const first = await app.request("/api/runner/jobs/1/results", {
      method: "POST",
      headers: requestHeaders(),
      body,
    });
    const replay = await app.request("/api/runner/jobs/1/results", {
      method: "POST",
      headers: requestHeaders(),
      body,
    });

    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ received: 2, upserted: 1 });
    expect(replay.status).toBe(200);
    expect(await replay.json()).toEqual({ received: 2, upserted: 1 });

    const savedPlace = await db.select().from(places)
      .where(eq(places.placeId, placeResult.place_id)).get();
    const linkedPlaces = await db.select().from(coveragePlaces).all();
    expect(savedPlace).toMatchObject({
      title: "Warung Mayong",
      regionCode: "3201010",
      regencyCode: "3201",
      regionMatch: "matched",
      websiteType: "instagram",
      thumbnailUrl: "https://images.example.test/place.jpg",
      reviewCount: 7,
      hasThumbnail: 1,
      hasHours: 1,
    });
    expect(linkedPlaces).toHaveLength(2);
    expect(linkedPlaces.map((link) => link.coverageId).sort()).toEqual([1, 2]);
    expect(await db.select().from(schema.enrichment).where(
      eq(schema.enrichment.placeId, existing.id),
    ).get()).toMatchObject({
      websiteStatus: "alive",
      instagramUrl: "https://instagram.com/warung",
      detectionSource: "manual",
      confidence: 0.9,
      enrichedAt: 1_700_000_000,
    });
    expect(await db.select().from(schema.scores).where(
      eq(schema.scores.placeId, existing.id),
    ).get()).toMatchObject({
      scoreVersion: 1,
      skorTotal: 60,
      tingkatan: "berkembang",
      breakdownJson: '{"source":"test"}',
    });
    expect(await db.select().from(schema.userPlaceWatches).all()).toEqual([
      expect.objectContaining({ userId: 7, placeId: existing.id }),
    ]);
  });

  it("rejects oversized or invalid batches before writing any place", async () => {
    const oversized = await app.request("/api/runner/jobs/1/results", {
      method: "POST",
      headers: requestHeaders(),
      body: `${JSON.stringify({ places: [placeResult] })}${" ".repeat(256 * 1024)}`,
    });
    const partlyInvalid = await app.request("/api/runner/jobs/1/results", {
      method: "POST",
      headers: requestHeaders(),
      body: JSON.stringify({
        places: [
          placeResult,
          { ...placeResult, place_id: "place-invalid", latitude: 91 },
        ],
      }),
    });

    expect(oversized.status).toBe(413);
    expect(partlyInvalid.status).toBe(400);
    expect(await db.select().from(places).all()).toHaveLength(0);
    expect(await db.select().from(coveragePlaces).all()).toHaveLength(0);
  });

  it("rejects jobs not owned by this runner and non-scrape jobs without writes", async () => {
    const body = JSON.stringify({ places: [placeResult] });
    const wrongOwner = await app.request("/api/runner/jobs/2/results", {
      method: "POST",
      headers: requestHeaders(),
      body,
    });
    const wrongType = await app.request("/api/runner/jobs/3/results", {
      method: "POST",
      headers: requestHeaders(),
      body,
    });

    expect(wrongOwner.status).toBe(409);
    expect(wrongType.status).toBe(409);
    expect(await db.select().from(places).all()).toHaveLength(0);
    expect(await db.select().from(coveragePlaces).all()).toHaveLength(0);
  });
});
