import { findRunner } from "../models/runner.repository.js";
import type { Database } from "../db/index.js";

export async function authenticateRunner(
  db: Database,
  runnerId: string,
  token: string,
): Promise<boolean> {
  const runner = await findRunner(db, runnerId);
  if (!runner) return false;
  return constantTimeEqual(runner.tokenHash, await hashToken(token));
}

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let result = 0;
  for (let i = 0; i < left.length; i++)
    result |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return result === 0;
}
