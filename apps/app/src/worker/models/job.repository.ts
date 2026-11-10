import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '../db/index.js';
import { jobs } from '../db/schema.js';

export async function claimNextJob(db: Database, runnerId: string, now: number, leaseSeconds: number) {
  return db.get<{
    id: number;
    type: string;
    payload_json: string;
    lease_expires_at: number;
    attempts: number;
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
    RETURNING id, type, payload_json, lease_expires_at, attempts
  `);
}

export async function extendOwnedJob(db: Database, id: number, runnerId: string, leaseExpiresAt: number) {
  return db.update(jobs).set({ leaseExpiresAt })
    .where(and(eq(jobs.id, id), eq(jobs.runnerId, runnerId), eq(jobs.status, 'running'))).run();
}

export async function completeOwnedJob(db: Database, id: number, runnerId: string, resultCount: number, now: number) {
  return db.update(jobs)
    .set({ status: 'done', resultCount, finishedAt: now, leaseExpiresAt: null })
    .where(and(eq(jobs.id, id), eq(jobs.runnerId, runnerId), eq(jobs.status, 'running'))).run();
}

export async function findOwnedRunningJob(db: Database, id: number, runnerId: string) {
  return db.select({ attempts: jobs.attempts, maxAttempts: jobs.maxAttempts })
    .from(jobs)
    .where(and(eq(jobs.id, id), eq(jobs.runnerId, runnerId), eq(jobs.status, 'running')))
    .get();
}

export async function failOwnedJob(
  db: Database,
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

export async function requeueExpiredJobs(db: Database, now: number) {
  await db.run(sql`
    UPDATE jobs
    SET status = CASE WHEN attempts >= max_attempts THEN 'failed' ELSE 'queued' END,
        runner_id = NULL,
        lease_expires_at = NULL,
        finished_at = CASE WHEN attempts >= max_attempts THEN ${now} ELSE NULL END,
        error = COALESCE(error, 'Lease job kedaluwarsa')
    WHERE status = 'running' AND lease_expires_at < ${now}
  `);
}
