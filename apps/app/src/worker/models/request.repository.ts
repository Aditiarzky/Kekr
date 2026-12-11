import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import type { Database, DatabaseSession } from "../db/index.js";
import {
  categories,
  coverage,
  jobWatchers,
  jobs,
  regions,
  settings,
  usageLog,
  users,
} from "../db/schema.js";

export type RequestListFilters = {
  status?: "queued" | "running" | "done" | "failed";
  regionCode?: string;
  categoryId?: number;
};

export function findUserRequestCounts(db: Database, userId: number) {
  return db.select({
    total: sql<number>`COUNT(*)`,
    queued: sql<number>`COALESCE(SUM(CASE WHEN ${jobs.status} = 'queued' THEN 1 ELSE 0 END), 0)`,
    running: sql<number>`COALESCE(SUM(CASE WHEN ${jobs.status} = 'running' THEN 1 ELSE 0 END), 0)`,
    done: sql<number>`COALESCE(SUM(CASE WHEN ${jobs.status} = 'done' THEN 1 ELSE 0 END), 0)`,
    failed: sql<number>`COALESCE(SUM(CASE WHEN ${jobs.status} = 'failed' THEN 1 ELSE 0 END), 0)`,
  })
    .from(jobs)
    .where(and(eq(jobs.requestedBy, userId), eq(jobs.type, "scrape")))
    .get();
}

export function findUserRequestCategories(db: Database, userId: number) {
  return db.select({
    id: categories.id,
    slug: categories.slug,
    name: categories.name,
    count: sql<number>`COUNT(*)`,
  })
    .from(jobs)
    .innerJoin(coverage, eq(coverage.id, jobs.coverageId))
    .innerJoin(categories, eq(categories.id, coverage.categoryId))
    .where(and(eq(jobs.requestedBy, userId), eq(jobs.type, "scrape")))
    .groupBy(categories.id, categories.slug, categories.name)
    .orderBy(desc(sql`COUNT(*)`), asc(categories.name), asc(categories.id))
    .all();
}

export function findUserRequestedJobs(
  db: Database,
  userId: number,
  filters: RequestListFilters,
  cursor: { createdAt: number; id: number } | null,
  limit: number,
) {
  const cursorCondition = cursor
    ? or(
        sql`${jobs.createdAt} < ${cursor.createdAt}`,
        and(
          eq(jobs.createdAt, cursor.createdAt),
          sql`${jobs.id} < ${cursor.id}`,
        ),
      )
    : undefined;
  const filterConditions = [
    eq(jobs.requestedBy, userId),
    eq(jobs.type, "scrape"),
    filters.status ? eq(jobs.status, filters.status) : undefined,
    filters.categoryId ? eq(categories.id, filters.categoryId) : undefined,
    filters.regionCode
      ? or(
          eq(coverage.regionCode, filters.regionCode),
          eq(coverage.regencyCode, filters.regionCode),
        )
      : undefined,
    cursorCondition,
  ];

  return db
    .select({
      id: jobs.id,
      status: jobs.status,
      type: jobs.type,
      resultCount: jobs.resultCount,
      error: jobs.error,
      createdAt: jobs.createdAt,
      startedAt: jobs.startedAt,
      finishedAt: jobs.finishedAt,
      coverageId: coverage.id,
      regionCode: coverage.regionCode,
      regencyCode: coverage.regencyCode,
      categoryId: categories.id,
      categorySlug: categories.slug,
      categoryName: categories.name,
      regionName: regions.name,
    })
    .from(jobs)
    .innerJoin(coverage, eq(coverage.id, jobs.coverageId))
    .innerJoin(categories, eq(categories.id, coverage.categoryId))
    .innerJoin(regions, eq(regions.code, coverage.regionCode))
    .where(and(...filterConditions))
    .orderBy(desc(jobs.createdAt), desc(jobs.id))
    .limit(limit + 1)
    .all();
}

export function findOrCreateCoverage(
  db: DatabaseSession,
  categoryId: number,
  regionCode: string,
  regencyCode: string,
) {
  return db.insert(coverage).values({
    categoryId,
    regionCode,
    regencyCode,
    status: "queued",
  })
    .onConflictDoUpdate({
      target: [coverage.categoryId, coverage.regionCode],
      set: {
        status: sql`CASE
          WHEN ${coverage.status} IN ('queued','running') THEN ${coverage.status}
          ELSE 'queued'
        END`,
      },
    })
    .returning({ id: coverage.id })
    .get();
}

export function createJob(
  db: DatabaseSession,
  params: {
    type: "scrape" | "enrich";
    coverageId: number | null;
    payloadJson: string;
    requestedBy: number | null;
    priority: number;
  },
) {
  return db.insert(jobs).values({
    type: params.type,
    coverageId: params.coverageId,
    payloadJson: params.payloadJson,
    requestedBy: params.requestedBy,
    priority: params.priority,
    status: "queued",
  }).onConflictDoNothing().returning({ id: jobs.id }).get();
}

export function createUsageLog(
  db: DatabaseSession,
  params: {
    userId: number;
    kind: "data_request" | "export_rows";
    amount: number;
    period: string;
    refJobId: number | null;
  },
) {
  return db.insert(usageLog).values(params).returning({ id: usageLog.id }).get();
}

export function countUserActiveJobs(db: DatabaseSession, userId: number) {
  return db.select({ count: sql<number>`COUNT(*)` })
    .from(jobs)
    .where(and(
      eq(jobs.requestedBy, userId),
      inArray(jobs.status, ["queued", "running"]),
      eq(jobs.type, "scrape"),
    ))
    .get()
    .then((r) => r?.count ?? 0);
}

export function countActiveJobWatchers(db: DatabaseSession, userId: number) {
  return db.select({ count: sql<number>`COUNT(DISTINCT ${jobs.id})` })
    .from(jobs)
    .innerJoin(jobWatchers, and(
      eq(jobWatchers.jobId, jobs.id),
      eq(jobWatchers.userId, userId),
    ))
    .where(and(
      inArray(jobs.status, ["queued", "running"]),
      eq(jobs.type, "scrape"),
    ))
    .get()
    .then((r) => r?.count ?? 0);
}

export function countUserActiveRequests(db: DatabaseSession, userId: number) {
  return db.select({ count: sql<number>`COUNT(DISTINCT ${jobs.id})` })
    .from(jobs)
    .leftJoin(jobWatchers, and(
      eq(jobWatchers.jobId, jobs.id),
      eq(jobWatchers.userId, userId),
    ))
    .where(and(
      inArray(jobs.status, ["queued", "running"]),
      eq(jobs.type, "scrape"),
      or(eq(jobs.requestedBy, userId), eq(jobWatchers.userId, userId)),
    ))
    .get()
    .then((r) => r?.count ?? 0);
}

export function countUsageInPeriod(
  db: DatabaseSession,
  userId: number,
  kind: "data_request" | "export_rows",
  period: string,
) {
  return db.select({ sum: sql<number>`COALESCE(SUM(${usageLog.amount}), 0)` })
    .from(usageLog)
    .where(and(
      eq(usageLog.userId, userId),
      eq(usageLog.kind, kind),
      eq(usageLog.period, period),
    ))
    .get()
    .then((r) => r?.sum ?? 0);
}

export function countJobsToday(
  db: DatabaseSession,
  type: "scrape" | "enrich",
  now: number = Math.floor(Date.now() / 1000),
) {
  const dayStart = new Date(now * 1000);
  dayStart.setUTCHours(0, 0, 0, 0);
  const dayStartEpoch = Math.floor(dayStart.getTime() / 1000);
  const nextDayStart = dayStartEpoch + 86400;

  return db.select({ count: sql<number>`COUNT(*)` })
    .from(jobs)
    .where(and(
      eq(jobs.type, type),
      sql`${jobs.createdAt} >= ${dayStartEpoch}`,
      sql`${jobs.createdAt} < ${nextDayStart}`,
    ))
    .get()
    .then((r) => r?.count ?? 0);
}

export function findActiveJobForCoverage(db: DatabaseSession, coverageId: number) {
  return db.select({
    id: jobs.id,
    type: jobs.type,
    status: jobs.status,
    coverageId: jobs.coverageId,
    requestedBy: jobs.requestedBy,
  }).from(jobs)
    .where(and(
      eq(jobs.coverageId, coverageId),
      eq(jobs.type, "scrape"),
      inArray(jobs.status, ["queued", "running"]),
    ))
    .get();
}

export function addJobWatcher(db: DatabaseSession, jobId: number, userId: number) {
  return db.insert(jobWatchers).values({ jobId, userId })
    .onConflictDoNothing()
    .run();
}

export function isJobWatchedByUser(
  db: DatabaseSession,
  jobId: number,
  userId: number,
) {
  return db.select({ jobId: jobWatchers.jobId })
    .from(jobWatchers)
    .where(and(
      eq(jobWatchers.jobId, jobId),
      eq(jobWatchers.userId, userId),
    ))
    .get()
    .then(Boolean);
}

export function findActiveCategoryById(db: DatabaseSession, id: number) {
  return db.select({
    id: categories.id,
    slug: categories.slug,
    name: categories.name,
    queryTemplate: categories.queryTemplate,
    freshnessGroup: categories.freshnessGroup,
  }).from(categories)
    .where(and(eq(categories.id, id), eq(categories.isActive, 1)))
    .get();
}

export function findRegionByCode(db: DatabaseSession, code: string) {
  return db.select({
    code: regions.code,
    name: regions.name,
    level: regions.level,
    parentCode: regions.parentCode,
    kind: regions.kind,
  }).from(regions)
    .where(eq(regions.code, code))
    .get();
}

export function findCoverageByCategoryAndRegion(
  db: DatabaseSession,
  categoryId: number,
  regionCode: string,
) {
  return db.select().from(coverage)
    .where(and(
      eq(coverage.categoryId, categoryId),
      eq(coverage.regionCode, regionCode),
    ))
    .get();
}

export function findRegionsByParent(db: DatabaseSession, parentCode: string) {
  return db.select({
    code: regions.code,
    level: regions.level,
    name: regions.name,
  }).from(regions)
    .where(eq(regions.parentCode, parentCode))
    .orderBy(asc(regions.code))
    .all();
}

export function getSetting(db: DatabaseSession, key: string) {
  return db.select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, key))
    .get()
    .then((r) => r?.value ?? null);
}

export function getUserMonthlyRequestQuota(db: DatabaseSession, userId: number) {
  return db.select({ quota: users.quotaRequestsMonthly })
    .from(users)
    .where(eq(users.id, userId))
    .get()
    .then((r) => r?.quota ?? null);
}
