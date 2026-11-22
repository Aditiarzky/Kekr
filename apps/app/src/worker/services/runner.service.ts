import { HTTPException } from "hono/http-exception";
import {
  claimNextJob,
  completeOwnedJob,
  extendOwnedJob,
  failOwnedJob,
  findOwnedRunningJob,
} from "../models/job.repository.js";
import { updateHeartbeat } from "../models/runner.repository.js";
import type { Database } from "../db/index.js";

const LEASE_SECONDS = 900;

export async function heartbeat(
  db: Database,
  runnerId: string,
  version?: string,
) {
  const now = currentTime();
  await updateHeartbeat(db, runnerId, version, now);
  return { server_time: now };
}

export async function claimJob(db: Database, runnerId: string) {
  const claimed = await claimNextJob(
    db,
    runnerId,
    currentTime(),
    LEASE_SECONDS,
  );
  if (!claimed) return null;

  let payload: unknown;
  try {
    payload = JSON.parse(claimed.payload_json);
  } catch (error) {
    console.error("Job payload JSON tidak valid", { jobId: claimed.id, error });
    throw new HTTPException(500, { message: "Payload job tidak valid." });
  }

  return {
    id: claimed.id,
    type: claimed.type,
    lease_expires_at: claimed.lease_expires_at,
    attempts: claimed.attempts,
    payload,
  };
}

export async function extendJob(
  db: Database,
  id: number,
  runnerId: string,
  seconds: number,
) {
  const leaseExpiresAt = currentTime() + seconds;
  const result = await extendOwnedJob(db, id, runnerId, leaseExpiresAt);
  if (result.rowsAffected === 0) throw jobConflict();
  return { lease_expires_at: leaseExpiresAt };
}

export async function completeJob(
  db: Database,
  id: number,
  runnerId: string,
  resultCount: number,
) {
  const result = await completeOwnedJob(
    db,
    id,
    runnerId,
    resultCount,
    currentTime(),
  );
  if (result.rowsAffected === 0) throw jobConflict();
  return { status: "done" as const };
}

export async function failJob(
  db: Database,
  id: number,
  runnerId: string,
  error: string,
  retryable: boolean,
) {
  const job = await findOwnedRunningJob(db, id, runnerId);
  if (!job) throw jobConflict();

  const retry = retryable && job.attempts < job.maxAttempts;
  const result = await failOwnedJob(
    db,
    id,
    runnerId,
    retry,
    error,
    currentTime(),
  );
  if (result.rowsAffected === 0) throw jobConflict();
  return { status: retry ? ("queued" as const) : ("failed" as const) };
}

function currentTime(): number {
  return Math.floor(Date.now() / 1000);
}

function jobConflict(): HTTPException {
  return new HTTPException(409, {
    message: "Job bukan milik runner ini atau sudah tidak berjalan.",
  });
}
