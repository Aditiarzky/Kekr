import { and, asc, eq, inArray, or, sql } from "drizzle-orm";
import type { Database } from "../db/index.js";
import {
  categories,
  coverage,
  coveragePlaces,
  places,
  regions,
  userMonitoredRegions,
  userPlaceWatches,
  users,
} from "../db/schema.js";

export const placeColumns = {
  id: places.id,
  placeId: places.placeId,
  cid: places.cid,
  title: places.title,
  categoryRaw: places.categoryRaw,
  address: places.address,
  boroughRaw: places.boroughRaw,
  regionCode: places.regionCode,
  regencyCode: places.regencyCode,
  regionMatch: places.regionMatch,
  latitude: places.latitude,
  longitude: places.longitude,
  phone: places.phone,
  websiteRaw: places.websiteRaw,
  websiteType: places.websiteType,
  thumbnailUrl: places.thumbnailUrl,
  reviewCount: places.reviewCount,
  reviewRating: places.reviewRating,
  lastReviewAt: places.lastReviewAt,
  hasThumbnail: places.hasThumbnail,
  hasHours: places.hasHours,
  hasAbout: places.hasAbout,
  firstSeenAt: places.firstSeenAt,
  lastFetchedAt: places.lastFetchedAt,
};

export type PlaceRow = typeof places.$inferSelect;

export function findPlaceById(db: Database, id: number) {
  return db.select(placeColumns).from(places).where(eq(places.id, id)).get();
}

export function isPlaceWatched(db: Database, userId: number, placeId: number) {
  return db
    .select({ placeId: userPlaceWatches.placeId })
    .from(userPlaceWatches)
    .where(and(
      eq(userPlaceWatches.userId, userId),
      eq(userPlaceWatches.placeId, placeId),
    ))
    .get()
    .then(Boolean);
}

export function insertPlaceWatch(db: Database, userId: number, placeId: number) {
  return db.insert(userPlaceWatches).values({ userId, placeId })
    .onConflictDoNothing()
    .run();
}

export function deletePlaceWatch(db: Database, userId: number, placeId: number) {
  return db.delete(userPlaceWatches)
    .where(and(
      eq(userPlaceWatches.userId, userId),
      eq(userPlaceWatches.placeId, placeId),
    ))
    .run();
}

export function isRegionMonitored(
  db: Database,
  userId: number,
  regencyCode: string,
) {
  return db
    .select({ regionCode: userMonitoredRegions.regionCode })
    .from(userMonitoredRegions)
    .where(and(
      eq(userMonitoredRegions.userId, userId),
      eq(userMonitoredRegions.regionCode, regencyCode),
    ))
    .get()
    .then(Boolean);
}

export function findPlaceCoverageDetails(db: Database, placeId: number) {
  return db
    .select({
      category_id: categories.id,
      category_name: categories.name,
      region_code: coverage.regionCode,
      region_name: regions.name,
      region_level: regions.level,
      last_fetched_at: coverage.lastFetchedAt,
      result_count: coverage.resultCount,
    })
    .from(coveragePlaces)
    .innerJoin(coverage, eq(coverage.id, coveragePlaces.coverageId))
    .innerJoin(categories, eq(categories.id, coverage.categoryId))
    .innerJoin(regions, eq(regions.code, coverage.regionCode))
    .where(eq(coveragePlaces.placeId, placeId))
    .orderBy(asc(categories.name), asc(regions.name), asc(coverage.id))
    .all();
}

export function findPlaceCoverageIds(
  db: Database,
  categoryId: number,
  regionCode: string,
) {
  return db
    .select({ id: coverage.id })
    .from(coverage)
    .where(
      and(
        eq(coverage.categoryId, categoryId),
        or(eq(coverage.regionCode, regionCode), eq(coverage.regencyCode, regionCode)),
      ),
    )
    .all();
}

export function findPlacesByCoverage(
  db: Database,
  params: {
    coverageIds: number[];
    websiteType?: string;
    regionMatch?: string;
    watched?: "true" | "false";
    q?: string;
    userId: number;
  },
) {
  const conditions = [inArray(coveragePlaces.coverageId, params.coverageIds)];
  if (params.websiteType) {
    conditions.push(eq(places.websiteType, params.websiteType));
  }
  if (params.regionMatch) {
    conditions.push(eq(places.regionMatch, params.regionMatch));
  }
  if (params.q?.trim()) {
    const needle = `%${params.q.trim().toLowerCase()}%`;
    conditions.push(sql`(
      LOWER(${places.title}) LIKE ${needle}
      OR LOWER(COALESCE(${places.address}, '')) LIKE ${needle}
      OR LOWER(COALESCE(${places.boroughRaw}, '')) LIKE ${needle}
      OR LOWER(COALESCE(${places.categoryRaw}, '')) LIKE ${needle}
    )`);
  }
  if (params.watched === "true") {
    conditions.push(eq(userPlaceWatches.userId, params.userId));
  }

  return db
    .select({ ...placeColumns, watchedBy: userPlaceWatches.userId })
    .from(places)
    .innerJoin(coveragePlaces, eq(coveragePlaces.placeId, places.id))
    .leftJoin(userPlaceWatches, and(
      eq(userPlaceWatches.placeId, places.id),
      eq(userPlaceWatches.userId, params.userId),
    ))
    .where(and(...conditions))
    .orderBy(asc(places.id))
    .all();
}

export function getUserMonthlyExportQuota(db: Database, userId: number) {
  return db.select({ quota: users.quotaExportMonthly })
    .from(users)
    .where(eq(users.id, userId))
    .get()
    .then((row) => row?.quota ?? null);
}
