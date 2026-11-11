import type { Database } from "../db/index.js";
import {
  deleteSessionById,
  findActiveSessionById,
  insertSession,
} from "../models/session.repository.js";

export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
export const SESSION_COOKIE_NAME = '__Host-umkm_session';

export async function createSession(
  db: Database,
  userId: number,
  now = Math.floor(Date.now() / 1000),
) {
  const token = randomToken();
  const expiresAt = now + SESSION_TTL_SECONDS;
  await insertSession(db, {
    id: await sha256(token),
    userId,
    expiresAt,
    createdAt: now,
  });
  return { token, expiresAt };
}

export async function hashSessionToken(token: string): Promise<string> {
  return sha256(token);
}

export async function findActiveSession(
  db: Database,
  token: string,
  now = Math.floor(Date.now() / 1000),
) {
  return findActiveSessionById(db, await sha256(token), now);
}

export async function revokeSession(db: Database, token: string) {
  await deleteSessionById(db, await sha256(token));
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return toHex(bytes);
}

async function sha256(value: string): Promise<string> {
  return toHex(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
  );
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}
