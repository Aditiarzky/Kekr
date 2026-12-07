import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { RunnerApi, RunnerApiError, type RunnerJob } from './api.js';
import { config } from './config.js';
import type { ScrapedPlace } from './adapters/gosom-docker.js';
import {
  processClaimedJob,
  runRunner,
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

async function waitFor(predicate: () => boolean): Promise<void> {
  const deadline = Date.now() + 1_000;
  while (!predicate()) {
    if (Date.now() >= deadline) throw new Error('Timed out waiting for runner lifecycle.');
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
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

  it('does not treat an aborted lease extension as a lost lease after scrape completion', async () => {
    let finishScrape!: () => void;
    const { api, completed, failures } = createApi({
      extend: async (_jobId, _seconds, signal) => {
        finishScrape();
        return new Promise((_, reject) => {
          signal?.addEventListener('abort', () => reject(new Error('extension aborted')), {
            once: true,
          });
        });
      },
    });
    const adapter: ScrapeAdapter = {
      run: async () => {
        await new Promise<void>((resolve) => {
          finishScrape = resolve;
        });
        return [];
      },
    };

    const outcome = await processClaimedJob(
      createJob({ lease_seconds: 3 }),
      api,
      adapter
    );

    assert.deepEqual(outcome, { status: 'completed', resultCount: 0 });
    assert.deepEqual(completed, [{ jobId: 12, count: 0 }]);
    assert.deepEqual(failures, []);
  });

  it('keeps heartbeating while the queue is idle', async () => {
    const controller = new AbortController();
    let claims = 0;
    let heartbeats = 0;
    const { api } = createApi({
      heartbeat: async () => {
        heartbeats += 1;
        return null;
      },
      claim: async () => {
        claims += 1;
        return null;
      },
    });

    const runner = runRunner(
      api,
      { run: async () => [] },
      0.005,
      controller.signal,
      { heartbeatIntervalMs: 10 }
    );
    await waitFor(() => claims >= 3 && heartbeats >= 2);
    controller.abort();
    await runner;

    assert.ok(claims >= 3);
    assert.ok(heartbeats >= 2);
  });

  it('keeps heartbeating during a scrape and stops the adapter on shutdown', async () => {
    const controller = new AbortController();
    let claims = 0;
    let heartbeats = 0;
    let scrapeAborted = false;
    const { api, failures } = createApi({
      heartbeat: async () => {
        heartbeats += 1;
        return null;
      },
      claim: async () => {
        claims += 1;
        return createJob();
      },
    });
    const adapter: ScrapeAdapter = {
      run: async (_payload, signal) => new Promise((_, reject) => {
        const abort = () => {
          scrapeAborted = true;
          reject(signal?.reason);
        };
        if (signal?.aborted) abort();
        else signal?.addEventListener('abort', abort, { once: true });
      }),
    };

    const runner = runRunner(
      api,
      adapter,
      0.005,
      controller.signal,
      { heartbeatIntervalMs: 10 }
    );
    await waitFor(() => claims === 1 && heartbeats >= 2);
    controller.abort(new Error('test shutdown'));
    await runner;

    assert.equal(claims, 1);
    assert.equal(scrapeAborted, true);
    assert.deepEqual(failures, [{
      jobId: 12,
      error: 'test shutdown',
      retryable: true,
    }]);
  });

  it('backs off exponentially after claim API errors', async () => {
    const controller = new AbortController();
    const claimTimes: number[] = [];
    const { api } = createApi({
      claim: async () => {
        claimTimes.push(Date.now());
        if (claimTimes.length < 3) throw new Error('temporary API failure');
        controller.abort();
        return null;
      },
    });
    const originalConsoleError = console.error;
    console.error = () => undefined;
    try {
      await runRunner(api, { run: async () => [] }, 0.04, controller.signal, {
        heartbeatIntervalMs: 1_000,
      });
    } finally {
      console.error = originalConsoleError;
    }

    assert.equal(claimTimes.length, 3);
    assert.ok(claimTimes[1] - claimTimes[0] >= 30);
    assert.ok(claimTimes[2] - claimTimes[1] >= 60);
  });

  it('cancels in-flight API requests and redacts runner credentials from errors', async () => {
    const originalFetch = globalThis.fetch;
    try {
      globalThis.fetch = async (_input, init) => new Promise((_, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('request aborted')), {
          once: true,
        });
      });
      const controller = new AbortController();
      const pendingClaim = new RunnerApi().claim(controller.signal);
      controller.abort();
      await assert.rejects(pendingClaim, /request aborted/);

      globalThis.fetch = async () => new Response(
        `Authorization: Bearer ${config.RUNNER_TOKEN}; token=${config.RUNNER_TOKEN}`,
        { status: 401 }
      );
      await assert.rejects(new RunnerApi().claim(), (error: unknown) => {
        assert.ok(error instanceof RunnerApiError);
        assert.equal(error.message.includes(config.RUNNER_TOKEN), false);
        assert.match(error.message, /\[REDACTED\]/);
        return true;
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
