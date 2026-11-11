import { deleteCookie, setCookie } from 'hono/cookie';
import type { Context } from 'hono';
import { and, eq, gt } from 'drizzle-orm';
import { sessions, users } from '../db/schema.js';
import type { Database } from '../db/index.js';
import type { AppEnv } from '../types.js';

export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
export const SESSION_COOKIE_NAME = '__Host-umkm_session';

export async function createSession(db: Database, userId: number, now = Math.floor(Date.now() / 1000)) {
  const token = randomToken();
  const expiresAt = now + SESSION_TTL_SECONDS;
  await db.insert(sessions).values({ id: await sha256(token), userId, expiresAt, createdAt: now }).run();
  return { token, expiresAt };
}

export function setSessionCookie(c: Context<AppEnv>, token: string) {
  setCookie(c, SESSION_COOKIE_NAME, token, {
    path: '/', httpOnly: true, secure: true, sameSite: 'Lax',
    maxAge: SESSION_TTL_SECONDS
  });
}

export function clearSessionCookie(c: Context<AppEnv>) {
  deleteCookie(c, SESSION_COOKIE_NAME, { path: '/', httpOnly: true, secure: true, sameSite: 'Lax' });
}

export async function hashSessionToken(token: string): Promise<string> {
  return sha256(token);
}

export async function findActiveSession(db: Database, token: string, now = Math.floor(Date.now() / 1000)) {
  return db.select({
    id: sessions.id,
    userId: sessions.userId,
    expiresAt: sessions.expiresAt,
    email: users.email,
    name: users.name,
    role: users.role,
    status: users.status,
  }).from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.id, await sha256(token)), gt(sessions.expiresAt, now)))
    .get();
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return toHex(bytes);
}

async function sha256(value: string): Promise<string> {
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
