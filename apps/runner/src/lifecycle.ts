import { RunnerApiError, type RunnerJob } from './api.js';
import { parseScrapeInput } from './adapters/gosom-docker.js';
import type { ScrapedPlace } from './adapters/gosom-docker.js';

const MAX_RESULTS_PER_BATCH = 20;
const HEARTBEAT_INTERVAL_MS = 30_000;
const MAX_RETRY_DELAY_MS = 60_000;

export interface RunnerApiClient {
  heartbeat(signal?: AbortSignal): Promise<unknown>;
  claim(signal?: AbortSignal): Promise<RunnerJob | null>;
  extend(jobId: number, seconds: number, signal?: AbortSignal): Promise<unknown>;
  results(jobId: number, places: ScrapedPlace[], signal?: AbortSignal): Promise<unknown>;
  complete(jobId: number, resultCount: number, signal?: AbortSignal): Promise<unknown>;
  fail(jobId: number, error: string, retryable: boolean, signal?: AbortSignal): Promise<unknown>;
}

export interface ScrapeAdapter {
  run(payload: unknown, signal?: AbortSignal): Promise<ScrapedPlace[]>;
}

export type JobOutcome =
  | { status: 'completed'; resultCount: number }
  | { status: 'failed'; error: string };

export interface RunnerLifecycleOptions {
  heartbeatIntervalMs?: number;
}

export async function processClaimedJob(
  job: RunnerJob,
  api: RunnerApiClient,
  adapter: ScrapeAdapter,
  shutdownSignal?: AbortSignal
): Promise<JobOutcome> {
  if (job.type !== 'scrape') {
    const error = `Tipe job "${job.type}" belum didukung runner.`;
    await api.fail(job.id, error, false);
    return { status: 'failed', error };
  }

  try {
    parseScrapeInput(job.payload);
  } catch (error) {
    const message = errorMessage(error).slice(0, 2000);
    await api.fail(job.id, message, false);
    return { status: 'failed', error: message };
  }

  if (!Number.isSafeInteger(job.lease_seconds) || job.lease_seconds < 1) {
    throw new Error(`Job ${job.id} memiliki lease_seconds yang tidak valid.`);
  }

  const jobController = new AbortController();
  const abortForShutdown = () => jobController.abort(shutdownSignal?.reason);
  if (shutdownSignal?.aborted) abortForShutdown();
  else shutdownSignal?.addEventListener('abort', abortForShutdown, { once: true });

  const leaseController = new AbortController();
  let leaseError: unknown;
  const leaseTask = keepLeaseAlive(
    job,
    api,
    leaseController.signal,
    (error) => {
      leaseError = error;
      jobController.abort(error);
    }
  );

  try {
    const places = await adapter.run(job.payload, jobController.signal);
    leaseController.abort();
    await leaseTask;
    if (leaseError !== undefined) throw leaseError;

    for (let index = 0; index < places.length; index += MAX_RESULTS_PER_BATCH) {
      await api.results(
        job.id,
        places.slice(index, index + MAX_RESULTS_PER_BATCH),
        jobController.signal
      );
    }
    await api.complete(job.id, places.length, jobController.signal);
    return { status: 'completed', resultCount: places.length };
  } catch (error) {
    leaseController.abort();
    await leaseTask;
    const failure = leaseError ?? error;
    const message = errorMessage(failure).slice(0, 2000);
    if (failure instanceof RunnerApiError && [401, 403, 409].includes(failure.status)) {
      return { status: 'failed', error: message };
    }
    const retryable = !(failure instanceof RunnerApiError && failure.status === 400);
    await api.fail(job.id, message, retryable);
    return { status: 'failed', error: message };
  } finally {
    leaseController.abort();
    shutdownSignal?.removeEventListener('abort', abortForShutdown);
  }
}

export async function runRunner(
  api: RunnerApiClient,
  adapter: ScrapeAdapter,
  pollSeconds: number,
  signal: AbortSignal,
  options: RunnerLifecycleOptions = {}
): Promise<void> {
  const heartbeatIntervalMs = options.heartbeatIntervalMs ?? HEARTBEAT_INTERVAL_MS;
  if (!Number.isSafeInteger(heartbeatIntervalMs) || heartbeatIntervalMs < 1) {
    throw new Error('heartbeatIntervalMs harus berupa bilangan bulat positif.');
  }

  const heartbeatTask = heartbeatLoop(api, signal, heartbeatIntervalMs);
  const baseRetryDelayMs = Math.min(pollSeconds * 1000, MAX_RETRY_DELAY_MS);
  let retryDelayMs = baseRetryDelayMs;

  while (!signal.aborted) {
    try {
      const job = await api.claim(signal);
      if (job) {
        console.info(`[runner] Job ${job.id} (${job.type}) diambil.`);
        const outcome = await processClaimedJob(job, api, adapter, signal);
        if (outcome.status === 'completed') {
          console.info(`[runner] Job ${job.id} selesai (${outcome.resultCount} hasil).`);
          retryDelayMs = baseRetryDelayMs;
        } else {
          console.error(`[runner] Job ${job.id} gagal: ${outcome.error}`);
          await delay(retryDelayMs, signal);
          retryDelayMs = Math.min(retryDelayMs * 2, MAX_RETRY_DELAY_MS);
        }
      } else {
        retryDelayMs = baseRetryDelayMs;
        await delay(pollSeconds * 1000, signal);
      }
    } catch (error) {
      if (!signal.aborted) {
        console.error('[runner] Gagal berkomunikasi atau memproses job:', error);
        await delay(retryDelayMs, signal);
        retryDelayMs = Math.min(retryDelayMs * 2, MAX_RETRY_DELAY_MS);
      }
    }
  }

  await heartbeatTask;
}

async function heartbeatLoop(
  api: RunnerApiClient,
  signal: AbortSignal,
  intervalMs: number
): Promise<void> {
  while (!signal.aborted) {
    try {
      await api.heartbeat(signal);
    } catch (error) {
      if (!signal.aborted) console.error('[runner] Heartbeat gagal:', error);
    }
    await delay(intervalMs, signal);
  }
}

async function keepLeaseAlive(
  job: RunnerJob,
  api: RunnerApiClient,
  signal: AbortSignal,
  onFailure: (error: unknown) => void
): Promise<void> {
  const intervalMs = Math.max(1_000, Math.floor(job.lease_seconds * 1000 / 3));
  while (!signal.aborted) {
    await delay(intervalMs, signal);
    if (signal.aborted) return;
    try {
      await api.extend(job.id, job.lease_seconds, signal);
    } catch (error) {
      if (signal.aborted) return;
      onFailure(error);
      return;
    }
  }
}

function delay(milliseconds: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();

  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, milliseconds);
    signal.addEventListener('abort', finish, { once: true });
  });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
