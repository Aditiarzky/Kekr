import { and, asc, eq, inArray, or, sql } from "drizzle-orm";
import type { Database } from "../db/index.js";
import {
  categories,
  coverage,
  coveragePlaces,
  places,
  regions,
  userMonitoredRegions,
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
    cursorId: number | null;
    limit: number;
    websiteType?: string;
    regionMatch?: string;
  },
) {
  const conditions = [inArray(coveragePlaces.coverageId, params.coverageIds)];
  if (params.cursorId !== null) {
    conditions.push(sql`${places.id} > ${params.cursorId}`);
  }
  if (params.websiteType) {
    conditions.push(eq(places.websiteType, params.websiteType));
  }
  if (params.regionMatch) {
    conditions.push(eq(places.regionMatch, params.regionMatch));
  }

  return db
    .select(placeColumns)
    .from(places)
    .innerJoin(coveragePlaces, eq(coveragePlaces.placeId, places.id))
    .where(and(...conditions))
    .orderBy(asc(places.id))
    .limit(params.limit + 1)
    .all();
}