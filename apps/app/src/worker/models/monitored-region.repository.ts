import { and, asc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { Database, DatabaseSession } from "../db/index.js";
import { regions, userMonitoredRegions } from "../db/schema.js";

const parentRegions = alias(regions, "parent_regions");

export const MAX_MONITORED_REGIONS = 15;

export function findMonitoredRegions(db: Database, userId: number) {
  return db
    .select({
      code: regions.code,
      name: regions.name,
      kind: regions.kind,
      level: regions.level,
      parent_code: regions.parentCode,
      parent_name: parentRegions.name,
      is_default: userMonitoredRegions.isDefault,
      created_at: userMonitoredRegions.createdAt,
    })
    .from(userMonitoredRegions)
    .innerJoin(regions, eq(regions.code, userMonitoredRegions.regionCode))
    .leftJoin(parentRegions, eq(parentRegions.code, regions.parentCode))
    .where(eq(userMonitoredRegions.userId, userId))
    .orderBy(sql`${userMonitoredRegions.isDefault} DESC`, asc(userMonitoredRegions.createdAt), asc(regions.code))
    .all();
}

export function findRegionLevelTwo(db: DatabaseSession, code: string) {
  return db
    .select({ code: regions.code, name: regions.name, kind: regions.kind, level: regions.level })
    .from(regions)
    .where(eq(regions.code, code))
    .get();
}

export function findMonitoredRegion(db: DatabaseSession, userId: number, regionCode: string) {
  return db
    .select({ userId: userMonitoredRegions.userId, regionCode: userMonitoredRegions.regionCode, isDefault: userMonitoredRegions.isDefault })
    .from(userMonitoredRegions)
    .where(and(eq(userMonitoredRegions.userId, userId), eq(userMonitoredRegions.regionCode, regionCode)))
    .get();
}

export function countMonitoredRegions(db: DatabaseSession, userId: number) {
  return db
    .select({ count: sql<number>`COUNT(*)` })
    .from(userMonitoredRegions)
    .where(eq(userMonitoredRegions.userId, userId))
    .get()
    .then((row) => Number(row?.count ?? 0));
}

export function insertMonitoredRegion(db: DatabaseSession, userId: number, regionCode: string, isDefault: number) {
  return db.insert(userMonitoredRegions).values({ userId, regionCode, isDefault }).run();
}

export function clearDefaultMonitoredRegion(db: DatabaseSession, userId: number) {
  return db.update(userMonitoredRegions).set({ isDefault: 0 }).where(eq(userMonitoredRegions.userId, userId)).run();
}

export function setMonitoredRegionDefault(db: DatabaseSession, userId: number, regionCode: string) {
  return db.update(userMonitoredRegions).set({ isDefault: 1 }).where(and(eq(userMonitoredRegions.userId, userId), eq(userMonitoredRegions.regionCode, regionCode))).run();
}

export function deleteMonitoredRegion(db: DatabaseSession, userId: number, regionCode: string) {
  return db.delete(userMonitoredRegions).where(and(eq(userMonitoredRegions.userId, userId), eq(userMonitoredRegions.regionCode, regionCode))).run();
}

export function findOldestRemainingRegion(db: DatabaseSession, userId: number) {
  return db
    .select({ regionCode: userMonitoredRegions.regionCode })
    .from(userMonitoredRegions)
    .where(eq(userMonitoredRegions.userId, userId))
    .orderBy(asc(userMonitoredRegions.createdAt), asc(userMonitoredRegions.regionCode))
    .limit(1)
    .get();
}
