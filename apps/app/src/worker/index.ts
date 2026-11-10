import { sql } from 'drizzle-orm';
import { createDatabase } from './db/index.js';
import { app } from './app.js';

interface Env {
  TURSO_DATABASE_URL: string;
  TURSO_AUTH_TOKEN: string;
  ASSETS: Fetcher;
}

export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: Env, context: ExecutionContext) {
    context.waitUntil(requeueExpiredJobs(env));
  }
};

async function requeueExpiredJobs(env: Env): Promise<void> {
  const db = createDatabase(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN);
  const now = Math.floor(Date.now() / 1000);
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
