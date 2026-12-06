import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { RunnerJob } from './api.js';
import type { ScrapedPlace } from './adapters/gosom-docker.js';
import {
  processClaimedJob,
  type RunnerApiClient,
  type ScrapeAdapter,
} from './lifecycle.js';

function createPlace(index: number): ScrapedPlace {
  return {
    place_id: `place-${index}`,
    cid: null,
    title: `Warung ${index}`,
    category: null,
    address: null,
    borough: null,
    latitude: null,
    longitude: null,
    phone: null,
    website: null,
    thumbnail_url: null,
    review_count: 0,
    review_rating: null,
    last_review_at: null,
    has_thumbnail: false,
    has_hours: false,
    has_about: false,
  };
}

function createApi(overrides: Partial<RunnerApiClient> = {}) {
  const resultBatches: ScrapedPlace[][] = [];
  const failures: Array<{ jobId: number; error: string; retryable: boolean }> = [];
  const completed: Array<{ jobId: number; count: number }> = [];
  const api: RunnerApiClient = {
    heartbeat: async () => null,
    claim: async () => null,
    extend: async () => null,
    results: async (jobId, places) => {
      resultBatches.push(places);
      return null;
    },
    complete: async (jobId, count) => {
      completed.push({ jobId, count });
      return null;
    },
    fail: async (jobId, error, retryable) => {
      failures.push({ jobId, error, retryable });
      return null;
    },
    ...overrides,
  };
  return { api, resultBatches, failures, completed };
}

function createJob(overrides: Partial<RunnerJob> = {}): RunnerJob {
  return {
    id: 12,
    type: 'scrape',
    lease_expires_at: 1_800_000_900,
    lease_seconds: 900,
    attempts: 1,
    payload: { query: 'warung di Mayong' },
    ...overrides,
  };
}

describe('runner job lifecycle', () => {
  it('uploads results in batches of at most 20 before completing the job', async () => {
    const { api, resultBatches, completed } = createApi();
    const adapter: ScrapeAdapter = {
      run: async () => Array.from({ length: 21 }, (_, index) => createPlace(index)),
    };

    const outcome = await processClaimedJob(createJob(), api, adapter);

    assert.deepEqual(resultBatches.map((batch) => batch.length), [20, 1]);
    assert.deepEqual(completed, [{ jobId: 12, count: 21 }]);
    assert.deepEqual(outcome, { status: 'completed', resultCount: 21 });
  });

  it('completes an empty scrape without sending an invalid empty result batch', async () => {
    const { api, resultBatches, completed } = createApi();
    const adapter: ScrapeAdapter = { run: async () => [] };

    const outcome = await processClaimedJob(createJob(), api, adapter);

    assert.deepEqual(resultBatches, []);
    assert.deepEqual(completed, [{ jobId: 12, count: 0 }]);
    assert.deepEqual(outcome, { status: 'completed', resultCount: 0 });
  });

  it('fails unsupported job types without invoking the scraper', async () => {
    const { api, failures } = createApi();
    const adapter: ScrapeAdapter = {
      run: async () => {
        throw new Error('The scraper must not run.');
      },
    };

    const outcome = await processClaimedJob(
      createJob({ type: 'enrich' }),
      api,
      adapter
    );

    assert.equal(outcome.status, 'failed');
    assert.deepEqual(failures, [{
      jobId: 12,
      error: 'Tipe job "enrich" belum didukung runner.',
      retryable: false,
    }]);
  });

  it('fails an invalid scrape payload without retrying it', async () => {
    const { api, failures } = createApi();
    const adapter: ScrapeAdapter = {
      run: async () => {
        throw new Error('The scraper must not run.');
      },
    };

    const outcome = await processClaimedJob(
      createJob({ payload: { query: '' } }),
      api,
      adapter
    );

    assert.equal(outcome.status, 'failed');
    assert.deepEqual(failures, [{
      jobId: 12,
      error: 'query harus berupa satu baris teks 1–512 karakter.',
      retryable: false,
    }]);
  });

  it('aborts scraping and reports retryable failure if lease renewal fails', async () => {
    const { api, failures } = createApi({
      extend: async () => {
        throw new Error('lease lost');
      },
    });
    const adapter: ScrapeAdapter = {
      run: async (_payload, signal) => new Promise((resolve, reject) => {
        if (signal?.aborted) {
          reject(signal.reason);
          return;
        }
        signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
      }),
    };

    const outcome = await processClaimedJob(
      createJob({ lease_seconds: 3 }),
      api,
      adapter
    );

    assert.deepEqual(outcome, { status: 'failed', error: 'lease lost' });
    assert.deepEqual(failures, [{ jobId: 12, error: 'lease lost', retryable: true }]);
  });
});
