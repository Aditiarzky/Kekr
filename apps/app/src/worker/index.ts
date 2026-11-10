import { createDatabase } from './db/index.js';
import { app } from './app.js';
import { requeueExpiredJobs } from './models/job.repository.js';

interface Env {
  TURSO_DATABASE_URL: string;
  TURSO_AUTH_TOKEN: string;
  ASSETS: Fetcher;
}

export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: Env, context: ExecutionContext) {
    context.waitUntil(handleExpiredJobLeases(env));
  }
};

async function handleExpiredJobLeases(env: Env): Promise<void> {
  const db = createDatabase(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN);
  const now = Math.floor(Date.now() / 1000);
  await requeueExpiredJobs(db, now);
}
