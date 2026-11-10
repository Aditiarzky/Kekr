import { config } from './config.js';

export interface RunnerJob {
  id: number;
  type: 'scrape' | 'enrich';
  lease_expires_at: number;
  attempts: number;
  payload: unknown;
}

export class RunnerApi {
  private readonly baseUrl = config.API_BASE_URL.replace(/\/+$/, '');

  private async request<T>(path: string, body?: unknown): Promise<T | null> {
    const response = await fetch(`${this.baseUrl}/api/runner${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.RUNNER_TOKEN}`,
        'X-Runner-Id': config.RUNNER_ID,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body ?? {})
    });
    if (response.status === 204) return null;
    const text = await response.text();
    if (!response.ok) throw new Error(`Runner API ${response.status}: ${text || response.statusText}`);
    return text ? JSON.parse(text) as T : null;
  }

  heartbeat() {
    return this.request<{ server_time: number }>('/heartbeat', { version: '0.1.0' });
  }

  async claim(): Promise<RunnerJob | null> {
    const result = await this.request<{ job: RunnerJob }>('/jobs/claim');
    return result?.job ?? null;
  }

  complete(jobId: number, resultCount: number) {
    return this.request<{ status: string }>(`/jobs/${jobId}/complete`, { result_count: resultCount });
  }

  fail(jobId: number, error: string, retryable: boolean) {
    return this.request<{ status: string }>(`/jobs/${jobId}/fail`, { error, retryable });
  }
}
