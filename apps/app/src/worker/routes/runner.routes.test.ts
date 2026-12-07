import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  authenticateRunner: vi.fn(),
  heartbeat: vi.fn(),
  claimJob: vi.fn(),
  extendJob: vi.fn(),
  completeJob: vi.fn(),
  failJob: vi.fn(),
  ingestScrapeResults: vi.fn()
}));

vi.mock('../services/runner-auth.service.js', () => ({
  authenticateRunner: mocks.authenticateRunner
}));

vi.mock('../services/runner.service.js', () => ({
  heartbeat: mocks.heartbeat,
  claimJob: mocks.claimJob,
  extendJob: mocks.extendJob,
  completeJob: mocks.completeJob,
  failJob: mocks.failJob,
  ingestScrapeResults: mocks.ingestScrapeResults
}));

import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { Database } from '../db/index.js';
import type { AppEnv } from '../types.js';
import { runnerRoutes } from './runner.routes.js';

const runnerId = 'runner-test';
const runnerToken = 'runner-secret-test-token';

function createTestApp() {
  const app = new Hono<AppEnv>();
  app.use('*', async (c, next) => {
    c.set('db', {} as Database);
    await next();
  });
  app.route('/api/runner', runnerRoutes);
  app.onError((error, c) => {
    if (error instanceof HTTPException) return c.json({ error: error.message }, error.status);
    return c.json({ error: 'Terjadi kesalahan internal.' }, 500);
  });
  return app;
}

function runnerHeaders() {
  return {
    Authorization: `Bearer ${runnerToken}`,
    'X-Runner-Id': runnerId,
    'Content-Type': 'application/json'
  };
}

describe('runner routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.authenticateRunner.mockResolvedValue(true);
  });

  it('rejects a request without runner credentials', async () => {
    const response = await createTestApp().request('/api/runner/heartbeat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'Autentikasi runner tidak valid.' });
    expect(mocks.authenticateRunner).not.toHaveBeenCalled();
  });

  it('rejects invalid runner credentials', async () => {
    mocks.authenticateRunner.mockResolvedValue(false);

    const response = await createTestApp().request('/api/runner/jobs/claim', {
      method: 'POST',
      headers: runnerHeaders(),
      body: JSON.stringify({})
    });

    expect(response.status).toBe(401);
    expect(mocks.claimJob).not.toHaveBeenCalled();
  });

  it('validates heartbeat input and returns server time', async () => {
    mocks.heartbeat.mockResolvedValue({ server_time: 1_800_000_000 });
    const app = createTestApp();

    const invalid = await app.request('/api/runner/heartbeat', {
      method: 'POST',
      headers: runnerHeaders(),
      body: JSON.stringify({ version: 'x'.repeat(41) })
    });
    expect(invalid.status).toBe(400);

    const response = await app.request('/api/runner/heartbeat', {
      method: 'POST',
      headers: runnerHeaders(),
      body: JSON.stringify({ version: '0.1.0' })
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ server_time: 1_800_000_000 });
    expect(mocks.heartbeat).toHaveBeenCalledWith(expect.anything(), runnerId, '0.1.0');
  });

  it('returns 204 when no job is queued and returns a job when one is available', async () => {
    const app = createTestApp();
    mocks.claimJob.mockResolvedValueOnce(null).mockResolvedValueOnce({
      id: 12,
      type: 'scrape',
      lease_expires_at: 1_800_000_900,
      lease_seconds: 900,
      attempts: 1,
      payload: { query: 'toko di Mayong' }
    });

    const emptyResponse = await app.request('/api/runner/jobs/claim', {
      method: 'POST',
      headers: runnerHeaders(),
      body: JSON.stringify({})
    });
    expect(emptyResponse.status).toBe(204);

    const jobResponse = await app.request('/api/runner/jobs/claim', {
      method: 'POST',
      headers: runnerHeaders(),
      body: JSON.stringify({})
    });
    expect(jobResponse.status).toBe(200);
    expect(await jobResponse.json()).toEqual({
      job: {
        id: 12,
        type: 'scrape',
        lease_expires_at: 1_800_000_900,
        lease_seconds: 900,
        attempts: 1,
        payload: { query: 'toko di Mayong' }
      }
    });
  });

  it('validates lease extension and job IDs before calling the service', async () => {
    mocks.extendJob.mockResolvedValue({ lease_expires_at: 1_800_000_900 });
    const app = createTestApp();

    const invalidId = await app.request('/api/runner/jobs/abc/extend', {
      method: 'POST',
      headers: runnerHeaders(),
      body: JSON.stringify({ seconds: 900 })
    });
    expect(invalidId.status).toBe(400);

    const invalidLease = await app.request('/api/runner/jobs/12/extend', {
      method: 'POST',
      headers: runnerHeaders(),
      body: JSON.stringify({ seconds: 30 })
    });
    expect(invalidLease.status).toBe(400);

    const response = await app.request('/api/runner/jobs/12/extend', {
      method: 'POST',
      headers: runnerHeaders(),
      body: JSON.stringify({ seconds: 900 })
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ lease_expires_at: 1_800_000_900 });
    expect(mocks.extendJob).toHaveBeenCalledWith(expect.anything(), 12, runnerId, 900);
  });

  it('returns 409 when a job is not owned by the runner or is no longer running', async () => {
    mocks.extendJob.mockRejectedValue(
      new HTTPException(409, { message: 'Job bukan milik runner ini atau sudah tidak berjalan.' })
    );

    const response = await createTestApp().request('/api/runner/jobs/12/extend', {
      method: 'POST',
      headers: runnerHeaders(),
      body: JSON.stringify({ seconds: 900 })
    });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: 'Job bukan milik runner ini atau sudah tidak berjalan.'
    });
  });

  it('validates and delegates complete and fail requests', async () => {
    mocks.completeJob.mockResolvedValue({ status: 'done' });
    mocks.failJob.mockResolvedValue({ status: 'queued' });
    const app = createTestApp();

    const invalidComplete = await app.request('/api/runner/jobs/12/complete', {
      method: 'POST',
      headers: runnerHeaders(),
      body: JSON.stringify({ result_count: -1 })
    });
    expect(invalidComplete.status).toBe(400);

    const completeResponse = await app.request('/api/runner/jobs/12/complete', {
      method: 'POST',
      headers: runnerHeaders(),
      body: JSON.stringify({ result_count: 7 })
    });
    expect(completeResponse.status).toBe(200);
    expect(await completeResponse.json()).toEqual({ status: 'done' });
    expect(mocks.completeJob).toHaveBeenCalledWith(expect.anything(), 12, runnerId, 7);

    const failResponse = await app.request('/api/runner/jobs/12/fail', {
      method: 'POST',
      headers: runnerHeaders(),
      body: JSON.stringify({ error: 'temporary failure', retryable: true })
    });
    expect(failResponse.status).toBe(200);
    expect(await failResponse.json()).toEqual({ status: 'queued' });
    expect(mocks.failJob).toHaveBeenCalledWith(expect.anything(), 12, runnerId, 'temporary failure', true);
  });

  it.each([
    ['/api/runner/jobs/12/enrichment', { items: [] }, 'enrichment']
  ])('returns 501 for the unimplemented %s endpoint', async (path, body, kind) => {
    const response = await createTestApp().request(path, {
      method: 'POST',
      headers: runnerHeaders(),
      body: JSON.stringify(body)
    });

    expect(response.status).toBe(501);
    expect(await response.json()).toEqual({
      error: `Penyimpanan ${kind} belum diimplementasikan; lihat docs/RUNNER-OPERATIONS.md.`
    });
  });

  it('validates and delegates scrape result batches', async () => {
    mocks.ingestScrapeResults.mockResolvedValue({ received: 1, upserted: 1 });
    const app = createTestApp();
    const invalid = await app.request('/api/runner/jobs/12/results', {
      method: 'POST',
      headers: runnerHeaders(),
      body: JSON.stringify({ places: [{ place_id: 'p1', title: 'Toko' }] })
    });
    expect(invalid.status).toBe(400);

    const place = {
      place_id: 'p1',
      title: 'Toko',
      review_count: 0,
      review_rating: null,
      last_review_at: null,
      has_thumbnail: false,
      has_hours: false,
      has_about: false
    };
    const emptyBatch = await app.request('/api/runner/jobs/12/results', {
      method: 'POST',
      headers: runnerHeaders(),
      body: JSON.stringify({ places: [] })
    });
    const oversizedTitle = await app.request('/api/runner/jobs/12/results', {
      method: 'POST',
      headers: runnerHeaders(),
      body: JSON.stringify({ places: [{ ...place, title: 'x'.repeat(301) }] })
    });
    expect(emptyBatch.status).toBe(400);
    expect(oversizedTitle.status).toBe(400);
    expect(mocks.ingestScrapeResults).not.toHaveBeenCalled();

    const response = await app.request('/api/runner/jobs/12/results', {
      method: 'POST',
      headers: runnerHeaders(),
      body: JSON.stringify({ places: [place] })
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ received: 1, upserted: 1 });
    expect(mocks.ingestScrapeResults).toHaveBeenCalledWith(
      expect.anything(),
      12,
      runnerId,
      [expect.objectContaining({ place_id: 'p1' })]
    );

    const maximumBatch = Array.from({ length: 20 }, (_, index) => ({
      ...place,
      place_id: `p${index + 1}`
    }));
    const maximumResponse = await app.request('/api/runner/jobs/12/results', {
      method: 'POST',
      headers: runnerHeaders(),
      body: JSON.stringify({ places: maximumBatch })
    });
    expect(maximumResponse.status).toBe(200);
    expect(mocks.ingestScrapeResults).toHaveBeenCalledTimes(2);
    expect(mocks.ingestScrapeResults.mock.calls[1][3]).toHaveLength(20);

    const oversizedBatch = await app.request('/api/runner/jobs/12/results', {
      method: 'POST',
      headers: runnerHeaders(),
      body: JSON.stringify({ places: [...maximumBatch, place] })
    });
    expect(oversizedBatch.status).toBe(400);
    expect(mocks.ingestScrapeResults).toHaveBeenCalledTimes(2);
  });
});
