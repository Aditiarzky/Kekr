import { and, asc, eq, inArray, or, sql } from "drizzle-orm";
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

export function searchRegionsByName(db: Database, name: string, level?: number) {
  // Gunakan nameNorm untuk case-insensitive prefix search
  const whereClause = level
    ? and(eq(regions.level, level), sql`${regions.nameNorm} LIKE ${name + '%'}`)
    : sql`${regions.nameNorm} LIKE ${name + '%'}`;

  return db.select({
    code: regions.code,
    name: regions.name,
    level: regions.level,
    parent_code: regions.parentCode,
    kind: regions.kind,
  }).from(regions)
    .where(whereClause)
    .orderBy(asc(regions.name), asc(regions.code))
    .all();
}

export function searchRegionsByParentAndName(db: Database, parentCode: string, name: string) {
  return db.select({
    code: regions.code,
    name: regions.name,
    level: regions.level,
    parent_code: regions.parentCode,
    kind: regions.kind,
  }).from(regions)
    .where(and(
      eq(regions.parentCode, parentCode),
      sql`${regions.nameNorm} LIKE ${name + '%'}`,
    ))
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

export function searchActiveCategories(db: Database, namePrefix?: string) {
  const normalized = namePrefix?.trim().toLowerCase();
  const whereClause = normalized
    ? and(
      eq(categories.isActive, 1),
      sql`(${categories.slug} LIKE ${normalized + '%'} OR ${categories.name} LIKE ${normalized + '%'})`,
    )
    : eq(categories.isActive, 1);

  return db.select({
    id: categories.id,
    slug: categories.slug,
    name: categories.name,
    freshness_group: categories.freshnessGroup,
  }).from(categories)
    .where(whereClause)
    .orderBy(asc(categories.name), asc(categories.id))
    .all();
}

export function searchCategoriesBySlug(db: Database, slug: string) {
  return db.select({
    id: categories.id,
    slug: categories.slug,
    name: categories.name,
    freshness_group: categories.freshnessGroup,
  }).from(categories)
    .where(and(eq(categories.slug, slug), eq(categories.isActive, 1)))
    .get();
}

export function findCategoryBySlug(db: Database, slug: string) {
  return db.select({
    id: categories.id,
    slug: categories.slug,
    name: categories.name,
    isActive: categories.isActive,
  }).from(categories)
    .where(eq(categories.slug, slug))
    .get();
}

export function createCategory(
  db: Database,
  input: { slug: string; name: string; queryTemplate: string },
) {
  return db.insert(categories).values({
    slug: input.slug,
    name: input.name,
    queryTemplate: input.queryTemplate,
  }).returning({
    id: categories.id,
    slug: categories.slug,
    name: categories.name,
    freshness_group: categories.freshnessGroup,
  }).get();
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
