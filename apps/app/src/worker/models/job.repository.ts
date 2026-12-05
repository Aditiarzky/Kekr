import { and, eq, lt, sql } from 'drizzle-orm';
import type { Database, DatabaseSession } from '../db/index.js';
import { coverage, jobs } from '../db/schema.js';

export async function claimNextJob(db: DatabaseSession, runnerId: string, now: number, leaseSeconds: number) {
  const rows = await db.all<{
    id: number;
    type: string;
    payload_json: string;
    lease_expires_at: number;
    attempts: number;
    coverage_id: number | null;
  }>(sql`
    UPDATE jobs
    SET status = 'running',
        attempts = attempts + 1,
        runner_id = ${runnerId},
        started_at = ${now},
        lease_expires_at = ${now + leaseSeconds}
    WHERE id = (
      SELECT id FROM jobs
      WHERE status = 'queued'
      ORDER BY priority DESC, created_at
      LIMIT 1
    )
    RETURNING id, type, payload_json, lease_expires_at, attempts, coverage_id
  `);
  return rows[0] ?? null;
}

export async function extendOwnedJob(db: Database, id: number, runnerId: string, leaseExpiresAt: number) {
  return db.update(jobs).set({ leaseExpiresAt })
    .where(and(eq(jobs.id, id), eq(jobs.runnerId, runnerId), eq(jobs.status, 'running'))).run();
}

export async function completeOwnedJob(db: DatabaseSession, id: number, runnerId: string, resultCount: number, now: number) {
  return db.update(jobs)
    .set({ status: 'done', resultCount, finishedAt: now, leaseExpiresAt: null })
    .where(and(eq(jobs.id, id), eq(jobs.runnerId, runnerId), eq(jobs.status, 'running'))).run();
}

export async function findOwnedRunningJob(db: DatabaseSession, id: number, runnerId: string) {
  return db.select({
    type: jobs.type,
    coverageId: jobs.coverageId,
    attempts: jobs.attempts,
    maxAttempts: jobs.maxAttempts,
  })
    .from(jobs)
    .where(and(eq(jobs.id, id), eq(jobs.runnerId, runnerId), eq(jobs.status, 'running')))
    .get();
}

export async function failOwnedJob(
  db: DatabaseSession,
  id: number,
  runnerId: string,
  retry: boolean,
  error: string,
  now: number
) {
  return db.update(jobs).set({
    status: retry ? 'queued' : 'failed',
    error,
    runnerId: null,
    leaseExpiresAt: null,
    finishedAt: retry ? null : now
  }).where(and(eq(jobs.id, id), eq(jobs.runnerId, runnerId), eq(jobs.status, 'running'))).run();
}

export async function setCoverageStatus(
  db: DatabaseSession,
  coverageId: number,
  status: 'queued' | 'running' | 'done' | 'failed',
) {
  return db.update(coverage).set({ status })
    .where(eq(coverage.id, coverageId)).run();
}

export async function completeCoverage(
  db: DatabaseSession,
  coverageId: number,
  resultCount: number,
  now: number,
) {
  return db.update(coverage)
    .set({ status: 'done', lastFetchedAt: now, resultCount })
    .where(eq(coverage.id, coverageId)).run();
}

export async function requeueExpiredJobs(db: Database, now: number) {
  await db.transaction(async (tx) => {
    const expiredJobs = await tx.select({
      id: jobs.id,
      coverageId: jobs.coverageId,
      attempts: jobs.attempts,
      maxAttempts: jobs.maxAttempts,
    }).from(jobs).where(and(
      eq(jobs.status, 'running'),
      lt(jobs.leaseExpiresAt, now),
    )).all();

    for (const job of expiredJobs) {
      const retry = job.attempts < job.maxAttempts;
      const result = await tx.update(jobs).set({
        status: retry ? 'queued' : 'failed',
        runnerId: null,
        leaseExpiresAt: null,
        finishedAt: retry ? null : now,
        error: sql`COALESCE(${jobs.error}, 'Lease job kedaluwarsa')`,
      }).where(and(
        eq(jobs.id, job.id),
        eq(jobs.status, 'running'),
        lt(jobs.leaseExpiresAt, now),
      )).run();

      if (result.rowsAffected > 0 && job.coverageId !== null) {
        await setCoverageStatus(tx, job.coverageId, retry ? 'queued' : 'failed');
      }
    }
  });
}
