import type { RunnerStatusResponse } from "../models/runner-status.js";

export async function fetchRunnerStatus(): Promise<RunnerStatusResponse> {
  const response = await fetch("/api/runner-status", {
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok) {
    const body = await response.json() as { error?: string };
    throw new Error(body.error ?? "Status runner gagal dimuat.");
  }
  return response.json() as Promise<RunnerStatusResponse>;
}
