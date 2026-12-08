import { and, desc, eq, inArray, sql, SQL } from "drizzle-orm";
import type { Database } from "../db/index.js";
import {
  jobs,
  regions,
  usageLog,
  userMonitoredRegions,
  userPlaceWatches,
  users,
} from "../db/schema.js";
import { nowEpoch } from "../util/time-config.js";

export type GoogleUserRecord = {
  sub: string;
  email: string;
  name: string;
  picture: string | null;
};

export async function findUserByGoogleSub(db: Database, googleSub: string) {
  return db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.googleSub, googleSub))
    .get();
}

export async function updateUserPurpose(
  db: Database,
  userId: number,
  purpose: string,
) {
  const result = await db
    .update(users)
    .set({
      purpose: purpose,
      updatedAt: nowEpoch(),
    })
    .where(
      and(eq(users.id, userId), inArray(users.status, ["pending", "approved"])),
    )
    .run();
  return result.rowsAffected;
}

export async function findOrCreateGoogleUser(
  db: Database,
  identity: GoogleUserRecord,
  adminEmail?: string,
) {
  const normalizedAdminEmail = adminEmail?.trim().toLowerCase();
  const isInitialAdmin =
    Boolean(normalizedAdminEmail) &&
    identity.email.toLowerCase() === normalizedAdminEmail;
  const existing = await findUserByGoogleSub(db, identity.sub);
  if (existing) {
    if (isInitialAdmin) await ensureInitialAdmin(db, existing.id);
    return existing;
  }

  try {
    const created = await db
      .insert(users)
      .values({
        googleSub: identity.sub,
        email: identity.email,
        name: identity.name,
        avatarUrl: identity.picture,
        ...(isInitialAdmin ? { role: "admin", status: "approved" } : {}),
      })
      .returning({ id: users.id })
      .get();
    return created;
  } catch {
    // Concurrent callbacks can race on the unique Google subject constraint.
    const concurrent = await findUserByGoogleSub(db, identity.sub);
    if (concurrent) {
      if (isInitialAdmin) await ensureInitialAdmin(db, concurrent.id);
      return concurrent;
    }
    throw new Error("Google user record could not be created.");
  }
}

async function ensureInitialAdmin(db: Database, userId: number) {
  await db
    .update(users)
    .set({ role: "admin", status: "approved" })
    .where(eq(users.id, userId))
    .run();
}

export async function findAdminUsers(
  db: Database,
  whereClause: SQL | undefined,
  limit: number,
  currentPeriod: string, // format: "YYYY-MM"
) {
  // 1. Ambil user sesuai filter & limit terlebih dahulu
  const targetUsers = db.$with("target_users").as(
    db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        avatarUrl: users.avatarUrl,
        role: users.role,
        status: users.status,
        purpose: users.purpose,
        quotaRequestsMonthly: users.quotaRequestsMonthly,
        quotaExportMonthly: users.quotaExportMonthly,
        reviewedAt: users.reviewedAt,
        reviewedBy: users.reviewedBy,
        reviewNote: users.reviewNote,
        updatedAt: users.updatedAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(whereClause)
      .orderBy(desc(users.createdAt), desc(users.id))
      .limit(limit + 1),
  );

  // 2. Statistik Jobs
  const jobStatsSq = db.$with("job_stats").as(
    db
      .select({
        userId: jobs.requestedBy,
        totalJobs: sql<number>`COUNT(*)`.as("total_jobs"),
        doneJobs:
          sql<number>`COUNT(CASE WHEN ${jobs.status} = 'done' THEN 1 END)`.as(
            "done_jobs",
          ),
        failedJobs:
          sql<number>`COUNT(CASE WHEN ${jobs.status} = 'failed' THEN 1 END)`.as(
            "failed_jobs",
          ),
        activeJobs:
          sql<number>`COUNT(CASE WHEN ${jobs.status} IN ('queued', 'running') THEN 1 END)`.as(
            "active_jobs",
          ),
        totalResults: sql<number>`COALESCE(SUM(${jobs.resultCount}), 0)`.as(
          "total_results",
        ),
        lastJobAt: sql<number | null>`MAX(${jobs.createdAt})`.as("last_job_at"),
      })
      .from(jobs)
      .where(sql`${jobs.requestedBy} IN (SELECT id FROM ${targetUsers})`)
      .groupBy(jobs.requestedBy),
  );

  // 3. Statistik Pemakaian Kuota Bulan Ini
  const usageStatsSq = db.$with("usage_stats").as(
    db
      .select({
        userId: usageLog.userId,
        usedRequests:
          sql<number>`COALESCE(SUM(CASE WHEN ${usageLog.kind} = 'data_request' THEN ${usageLog.amount} END), 0)`.as(
            "used_requests",
          ),
        usedExports:
          sql<number>`COALESCE(SUM(CASE WHEN ${usageLog.kind} = 'export_rows' THEN ${usageLog.amount} END), 0)`.as(
            "used_exports",
          ),
      })
      .from(usageLog)
      .where(
        and(
          eq(usageLog.period, currentPeriod),
          sql`${usageLog.userId} IN (SELECT id FROM ${targetUsers})`,
        ),
      )
      .groupBy(usageLog.userId),
  );

  // 4. Statistik Monitored Regions + Nama Wilayah Default
  const regionStatsSq = db.$with("region_stats").as(
    db
      .select({
        userId: userMonitoredRegions.userId,
        monitoredRegionsCount: sql<number>`COUNT(*)`.as(
          "monitored_regions_count",
        ),
        defaultRegionCode: sql<
          string | null
        >`MAX(CASE WHEN ${userMonitoredRegions.isDefault} = 1 THEN ${regions.code} END)`.as(
          "default_region_code",
        ),
        defaultRegionName: sql<
          string | null
        >`MAX(CASE WHEN ${userMonitoredRegions.isDefault} = 1 THEN ${regions.name} END)`.as(
          "default_region_name",
        ),
      })
      .from(userMonitoredRegions)
      .leftJoin(regions, eq(userMonitoredRegions.regionCode, regions.code))
      .where(
        sql`${userMonitoredRegions.userId} IN (SELECT id FROM ${targetUsers})`,
      )
      .groupBy(userMonitoredRegions.userId),
  );

  // 5. Statistik Place Watches
  const watchStatsSq = db.$with("watch_stats").as(
    db
      .select({
        userId: userPlaceWatches.userId,
        watchedPlacesCount: sql<number>`COUNT(*)`.as("watched_places_count"),
      })
      .from(userPlaceWatches)
      .where(sql`${userPlaceWatches.userId} IN (SELECT id FROM ${targetUsers})`)
      .groupBy(userPlaceWatches.userId),
  );

  // 6. Gabungkan semua ke targetUsers
  return db
    .with(targetUsers, jobStatsSq, usageStatsSq, regionStatsSq, watchStatsSq)
    .select({
      id: targetUsers.id,
      email: targetUsers.email,
      name: targetUsers.name,
      avatarUrl: targetUsers.avatarUrl,
      role: targetUsers.role,
      status: targetUsers.status,
      purpose: targetUsers.purpose,
      quotaRequestsMonthly: targetUsers.quotaRequestsMonthly,
      quotaExportMonthly: targetUsers.quotaExportMonthly,
      reviewedAt: targetUsers.reviewedAt,
      reviewedBy: targetUsers.reviewedBy,
      reviewNote: targetUsers.reviewNote,
      updatedAt: targetUsers.updatedAt,
      createdAt: targetUsers.createdAt,

      jobStats: {
        totalJobs: sql<number>`COALESCE(${jobStatsSq.totalJobs}, 0)`.mapWith(
          Number,
        ),
        doneJobs: sql<number>`COALESCE(${jobStatsSq.doneJobs}, 0)`.mapWith(
          Number,
        ),
        failedJobs: sql<number>`COALESCE(${jobStatsSq.failedJobs}, 0)`.mapWith(
          Number,
        ),
        activeJobs: sql<number>`COALESCE(${jobStatsSq.activeJobs}, 0)`.mapWith(
          Number,
        ),
        totalResults:
          sql<number>`COALESCE(${jobStatsSq.totalResults}, 0)`.mapWith(Number),
        lastJobAt: jobStatsSq.lastJobAt,
      },

      quotaStats: {
        requestsLimit: targetUsers.quotaRequestsMonthly,
        requestsUsed:
          sql<number>`COALESCE(${usageStatsSq.usedRequests}, 0)`.mapWith(
            Number,
          ),
        exportsLimit: targetUsers.quotaExportMonthly,
        exportsUsed:
          sql<number>`COALESCE(${usageStatsSq.usedExports}, 0)`.mapWith(Number),
      },

      monitoringStats: {
        monitoredRegionsCount:
          sql<number>`COALESCE(${regionStatsSq.monitoredRegionsCount}, 0)`.mapWith(
            Number,
          ),
        defaultRegionCode: regionStatsSq.defaultRegionCode,
        defaultRegionName: regionStatsSq.defaultRegionName,
        watchedPlacesCount:
          sql<number>`COALESCE(${watchStatsSq.watchedPlacesCount}, 0)`.mapWith(
            Number,
          ),
      },
    })
    .from(targetUsers)
    .leftJoin(jobStatsSq, eq(targetUsers.id, jobStatsSq.userId))
    .leftJoin(usageStatsSq, eq(targetUsers.id, usageStatsSq.userId))
    .leftJoin(regionStatsSq, eq(targetUsers.id, regionStatsSq.userId))
    .leftJoin(watchStatsSq, eq(targetUsers.id, watchStatsSq.userId))
    .orderBy(desc(targetUsers.createdAt), desc(targetUsers.id));
}

export async function findAdminUserRoleRepo(db: Database, userId: number) {
  return db
    .select({ id: users.id, role: users.role, status: users.status })
    .from(users)
    .where(eq(users.id, userId))
    .get();
}

export async function updateAdminUserRoleRepo(
  db: Database,
  userId: number,
  role: "user" | "admin",
) {
  const where =
    role === "admin"
      ? and(eq(users.id, userId), eq(users.status, "approved"))
      : and(
          eq(users.id, userId),
          sql`(
            "users"."role" <> 'admin'
            OR "users"."status" <> 'approved'
            OR (
              SELECT COUNT(*) FROM "users" AS active_admins
              WHERE active_admins."role" = 'admin'
                AND active_admins."status" = 'approved'
            ) > 1
          )`,
        );

  return db
    .update(users)
    .set({ role, updatedAt: nowEpoch() })
    .where(where)
    .returning({ id: users.id, role: users.role, status: users.status })
    .get();
}

export async function createAdminReviewRepo(
  db: Database,
  userId: number,
  decision: "approved" | "rejected" | "suspended",
  reviewerId: number,
  note: string | null,
) {
  const user = await db
    .select({ id: users.id, role: users.role })
    .from(users)
    .where(eq(users.id, userId))
    .get();

  if (user?.role === "admin") {
    throw new Error("Cannot review an admin user.");
  }

  return db
    .update(users)
    .set({
      status: decision,
      reviewedAt: nowEpoch(),
      reviewedBy: reviewerId,
      reviewNote: note,
    })
    .where(eq(users.id, userId))
    .returning({
      id: users.id,
      email: users.email,
      name: users.name,
      avatarUrl: users.avatarUrl,
      role: users.role,
      status: users.status,
      purpose: users.purpose,
      reviewedAt: users.reviewedAt,
      reviewedBy: users.reviewedBy,
      reviewNote: users.reviewNote,
      createdAt: users.createdAt,
    });
}
