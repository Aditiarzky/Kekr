import { and, asc, eq, inArray } from "drizzle-orm";
import type { Database } from "../db/index.js";
import { categories, coverage, jobs, regions, settings } from "../db/schema.js";

export function findRegionByCode(db: Database, code: string) {
  return db.select({
    code: regions.code,
    name: regions.name,
    level: regions.level,
    parentCode: regions.parentCode,
    kind: regions.kind,
  }).from(regions).where(eq(regions.code, code)).get();
}

export function findRegionsByLevel(db: Database, level: number) {
  return db.select({
    code: regions.code,
    name: regions.name,
    level: regions.level,
    parent_code: regions.parentCode,
    kind: regions.kind,
  }).from(regions)
    .where(eq(regions.level, level))
    .orderBy(asc(regions.name), asc(regions.code))
    .all();
}

export function findRegionsByParent(db: Database, parentCode: string) {
  return db.select({
    code: regions.code,
    name: regions.name,
    level: regions.level,
    parent_code: regions.parentCode,
    kind: regions.kind,
  }).from(regions)
    .where(eq(regions.parentCode, parentCode))
    .orderBy(asc(regions.name), asc(regions.code))
    .all();
}

export function findActiveCategories(db: Database) {
  return db.select({
    id: categories.id,
    slug: categories.slug,
    name: categories.name,
    freshness_group: categories.freshnessGroup,
  }).from(categories)
    .where(eq(categories.isActive, 1))
    .orderBy(asc(categories.name), asc(categories.id))
    .all();
}

export function findActiveCategoryById(db: Database, id: number) {
  return db.select({
    id: categories.id,
    freshnessGroup: categories.freshnessGroup,
  }).from(categories)
    .where(and(eq(categories.id, id), eq(categories.isActive, 1)))
    .get();
}

export function findCoverageRows(
  db: Database,
  categoryId: number,
  regionCodes: string[],
) {
  if (regionCodes.length === 0) return Promise.resolve([]);

  return db.select({
    regionCode: coverage.regionCode,
    status: coverage.status,
    lastFetchedAt: coverage.lastFetchedAt,
    resultCount: coverage.resultCount,
    jobStatus: jobs.status,
  }).from(coverage)
    .leftJoin(jobs, and(
      eq(jobs.coverageId, coverage.id),
      eq(jobs.type, "scrape"),
      inArray(jobs.status, ["queued", "running"]),
    ))
    .where(and(
      eq(coverage.categoryId, categoryId),
      inArray(coverage.regionCode, regionCodes),
    ))
    .all();
}

export function findSettingValues(db: Database, keys: string[]) {
  if (keys.length === 0) return Promise.resolve([]);
  return db.select({ key: settings.key, value: settings.value })
    .from(settings)
    .where(inArray(settings.key, keys))
    .all();
}
