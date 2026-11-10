import type { Context } from 'hono';
import { checkDatabaseConnection, isSupportedDatabaseUrl } from '../services/health.service.js';
import type { AppEnv } from '../types.js';

export function healthController(c: Context<AppEnv>) {
  return c.json({ status: 'ok', service: 'umkm-digital-radar-api' });
}

export async function databaseHealthController(c: Context<AppEnv>) {
  const { TURSO_DATABASE_URL, TURSO_AUTH_TOKEN } = c.env;
  if (!TURSO_DATABASE_URL || !TURSO_AUTH_TOKEN) {
    return c.json({ status: 'error', database: 'not_configured' }, 503);
  }
  if (!isSupportedDatabaseUrl(TURSO_DATABASE_URL)) {
    return c.json({ status: 'error', database: 'invalid_url_scheme', expected: 'libsql://' }, 503);
  }

  try {
    await checkDatabaseConnection(c.env);
    return c.json({ status: 'ok', database: 'connected' });
  } catch (error) {
    console.error('Database connectivity check failed', error);
    return c.json({ status: 'error', database: 'unavailable' }, 503);
  }
}
