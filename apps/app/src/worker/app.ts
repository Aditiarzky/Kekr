import { zValidator } from '@hono/zod-validator';
import { and, eq, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { createDatabase, type Database } from './db/index.js';
import { jobs, runners } from './db/schema.js';

type Bindings = {
  TURSO_DATABASE_URL: string;
  TURSO_AUTH_TOKEN: string;
  ASSETS: Fetcher;
};

type Variables = {
  db: Database;
  runnerId: string;
};

const app = new Hono<{ Bindings: Bindings; Variables: Variables }>().basePath('/api');

app.use('/runner/*', async (c, next) => {
  if (!c.env.TURSO_DATABASE_URL || !c.env.TURSO_AUTH_TOKEN) {
    throw new HTTPException(503, { message: 'Database belum dikonfigurasi.' });
  }
  if (!isSupportedDatabaseUrl(c.env.TURSO_DATABASE_URL)) {
    throw new HTTPException(503, { message: 'TURSO_DATABASE_URL harus memakai skema yang didukung, misalnya libsql://.' });
  }
  c.set('db', createDatabase(c.env.TURSO_DATABASE_URL, c.env.TURSO_AUTH_TOKEN));
  await next();
});

app.get('/health', (c) => c.json({ status: 'ok', service: 'umkm-digital-radar-api' }));

app.get('/health/database', async (c) => {
  const { TURSO_DATABASE_URL, TURSO_AUTH_TOKEN } = c.env;
  if (!TURSO_DATABASE_URL || !TURSO_AUTH_TOKEN) {
    return c.json({ status: 'error', database: 'not_configured' }, 503);
  }
  if (!isSupportedDatabaseUrl(TURSO_DATABASE_URL)) {
    return c.json({ status: 'error', database: 'invalid_url_scheme', expected: 'libsql://' }, 503);
  }

  try {
    const db = createDatabase(TURSO_DATABASE_URL, TURSO_AUTH_TOKEN);
    await db.get(sql`SELECT 1`);
    return c.json({ status: 'ok', database: 'connected' });
  } catch (error) {
    console.error('Database connectivity check failed', error);
    return c.json({ status: 'error', database: 'unavailable' }, 503);
  }
});

const runnerApi = new Hono<{ Bindings: Bindings; Variables: Variables }>();
runnerApi.use('*', async (c, next) => {
  const runnerId = c.req.header('X-Runner-Id');
  const authorization = c.req.header('Authorization');
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!runnerId || !token) throw new HTTPException(401, { message: 'Autentikasi runner tidak valid.' });

  const tokenHash = await hashToken(token);
  const runner = await c.get('db').select({ id: runners.id, tokenHash: runners.tokenHash })
    .from(runners).where(eq(runners.id, runnerId)).get();
  if (!runner || !constantTimeEqual(runner.tokenHash, tokenHash)) {
    throw new HTTPException(401, { message: 'Autentikasi runner tidak valid.' });
  }
  c.set('runnerId', runnerId);
  await next();
});

runnerApi.post('/heartbeat', zValidator('json', z.object({ version: z.string().max(40).optional() })), async (c) => {
  const now = Math.floor(Date.now() / 1000);
  await c.get('db').update(runners)
    .set({ lastSeenAt: now, version: c.req.valid('json').version ?? null })
    .where(eq(runners.id, c.get('runnerId'))).run();
  return c.json({ server_time: now });
});

runnerApi.post('/jobs/claim', async (c) => {
  const runnerId = c.get('runnerId');
  const now = Math.floor(Date.now() / 1000);
  const leaseSeconds = 900;
  const claimed = await c.get('db').get<{ id: number; type: string; payload_json: string; lease_expires_at: number; attempts: number }>(
    // One conditional UPDATE keeps concurrent runners from claiming the same queued job.
    sql`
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
    `
  );
  if (!claimed) return c.body(null, 204);
  let payload: unknown;
  try {
    payload = JSON.parse(claimed.payload_json);
  } catch (error) {
    console.error('Job payload JSON tidak valid', { jobId: claimed.id, error });
    throw new HTTPException(500, { message: 'Payload job tidak valid.' });
  }
  return c.json({ job: { id: claimed.id, type: claimed.type, lease_expires_at: claimed.lease_expires_at, attempts: claimed.attempts, payload } });
});

runnerApi.post('/jobs/:id/extend', zValidator('json', z.object({ seconds: z.number().int().min(60).max(3600).default(900) })), async (c) => {
  const id = parseJobId(c.req.param('id'));
  const now = Math.floor(Date.now() / 1000);
  const leaseExpiresAt = now + c.req.valid('json').seconds;
  const result = await c.get('db').update(jobs).set({ leaseExpiresAt })
    .where(and(eq(jobs.id, id), eq(jobs.runnerId, c.get('runnerId')), eq(jobs.status, 'running'))).run();
  if (result.rowsAffected === 0) throw new HTTPException(409, { message: 'Job bukan milik runner ini atau sudah tidak berjalan.' });
  return c.json({ lease_expires_at: leaseExpiresAt });
});

runnerApi.post('/jobs/:id/complete', zValidator('json', z.object({ result_count: z.number().int().nonnegative() })), async (c) => {
  const id = parseJobId(c.req.param('id'));
  const result = await c.get('db').update(jobs)
    .set({ status: 'done', resultCount: c.req.valid('json').result_count, finishedAt: Math.floor(Date.now() / 1000), leaseExpiresAt: null })
    .where(and(eq(jobs.id, id), eq(jobs.runnerId, c.get('runnerId')), eq(jobs.status, 'running'))).run();
  if (result.rowsAffected === 0) throw new HTTPException(409, { message: 'Job bukan milik runner ini atau sudah tidak berjalan.' });
  return c.json({ status: 'done' });
});

runnerApi.post('/jobs/:id/fail', zValidator('json', z.object({ error: z.string().min(1).max(2000), retryable: z.boolean() })), async (c) => {
  const id = parseJobId(c.req.param('id'));
  const body = c.req.valid('json');
  const job = await c.get('db').select({ attempts: jobs.attempts, maxAttempts: jobs.maxAttempts, coverageId: jobs.coverageId })
    .from(jobs).where(and(eq(jobs.id, id), eq(jobs.runnerId, c.get('runnerId')), eq(jobs.status, 'running'))).get();
  if (!job) throw new HTTPException(409, { message: 'Job bukan milik runner ini atau sudah tidak berjalan.' });
  const retry = body.retryable && job.attempts < job.maxAttempts;
  await c.get('db').update(jobs).set({
    status: retry ? 'queued' : 'failed',
    error: body.error,
    runnerId: null,
    leaseExpiresAt: null,
    finishedAt: retry ? null : Math.floor(Date.now() / 1000)
  }).where(and(eq(jobs.id, id), eq(jobs.runnerId, c.get('runnerId')), eq(jobs.status, 'running'))).run();
  return c.json({ status: retry ? 'queued' : 'failed' });
});

runnerApi.post('/jobs/:id/results', () => {
  throw new HTTPException(501, { message: 'Penyimpanan hasil belum diimplementasikan; lihat docs/runner-api.md.' });
});
runnerApi.post('/jobs/:id/enrichment', () => {
  throw new HTTPException(501, { message: 'Penyimpanan enrichment belum diimplementasikan; lihat docs/runner-api.md.' });
});

app.route('/runner', runnerApi);

app.onError((error, c) => {
  if (error instanceof HTTPException) return c.json({ error: error.message }, error.status);
  console.error('API error', error);
  return c.json({ error: 'Terjadi kesalahan internal.' }, 500);
});

function parseJobId(value: string): number {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw new HTTPException(400, { message: 'ID job tidak valid.' });
  return id;
}

function isSupportedDatabaseUrl(value: string): boolean {
  try {
    return ['libsql:', 'https:', 'http:', 'wss:', 'ws:', 'file:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let result = 0;
  for (let i = 0; i < left.length; i++) result |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return result === 0;
}

export { app };
