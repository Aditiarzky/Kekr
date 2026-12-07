import { config } from './config.js';
import type { ScrapedPlace } from './adapters/gosom-docker.js';

export interface RunnerJob {
  id: number;
  type: 'scrape' | 'enrich';
  lease_expires_at: number;
  lease_seconds: number;
  attempts: number;
  payload: unknown;
}

export class RunnerApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'RunnerApiError';
  }
}

export class RunnerApi {
  private readonly baseUrl = config.API_BASE_URL.replace(/\/+$/, '');

  private async request<T>(
    path: string,
    body?: unknown,
    signal?: AbortSignal
  ): Promise<T | null> {
    const response = await fetch(`${this.baseUrl}/api/runner${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.RUNNER_TOKEN}`,
        'X-Runner-Id': config.RUNNER_ID,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body ?? {}),
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(30_000)])
        : AbortSignal.timeout(30_000)
    });
    if (response.status === 204) return null;
    const text = await response.text();
    if (!response.ok) {
      throw new RunnerApiError(
        response.status,
        `Runner API ${response.status}: ${redactCredentials(text) || response.statusText}`
      );
    }
    if (!text) return null;
    try {
      return JSON.parse(text) as T;
    } catch (error) {
      throw new Error(`Respons Runner API ${path} bukan JSON yang valid.`, { cause: error });
    }
  }

  heartbeat(signal?: AbortSignal) {
    return this.request<{ server_time: number }>('/heartbeat', { version: '0.1.0' }, signal);
  }

  async claim(signal?: AbortSignal): Promise<RunnerJob | null> {
    const result = await this.request<{ job: RunnerJob }>('/jobs/claim', {}, signal);
    return result?.job ?? null;
  }

  extend(jobId: number, seconds: number, signal?: AbortSignal) {
    return this.request<{ lease_expires_at: number }>(`/jobs/${jobId}/extend`, { seconds }, signal);
  }

  results(jobId: number, places: ScrapedPlace[], signal?: AbortSignal) {
    return this.request<{ received: number; upserted: number }>(
      `/jobs/${jobId}/results`,
      { places },
      signal
    );
  }

  complete(jobId: number, resultCount: number, signal?: AbortSignal) {
    return this.request<{ status: string }>(
      `/jobs/${jobId}/complete`,
      { result_count: resultCount },
      signal
    );
  }

  fail(jobId: number, error: string, retryable: boolean, signal?: AbortSignal) {
    return this.request<{ status: string }>(`/jobs/${jobId}/fail`, { error, retryable }, signal);
  }
}

function redactCredentials(text: string): string {
  return text
    .replaceAll(config.RUNNER_TOKEN, '[REDACTED]')
    .replace(/Bearer\s+[^\s"'\\]+/gi, 'Bearer [REDACTED]');
}
