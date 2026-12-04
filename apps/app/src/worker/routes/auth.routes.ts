import { Hono } from 'hono';
import type { MiddlewareHandler } from 'hono';
import { csrf } from 'hono/csrf';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { createDatabase } from '../db/index.js';
import {
  currentAccountController,
  googleCallbackController,
  googleLoginController,
  logoutController,
  updatePurposeController,
} from '../controllers/auth.controller.js';
import { requireSession } from '../services/auth-middleware.js';
import { createOAuthRateLimitMiddleware } from '../services/rate-limit.middleware.js';
import type { AppEnv } from '../types.js';

export const authRoutes = new Hono<AppEnv>();
const purposeSchema = z.object({ purpose: z.string().trim().min(1).max(1000) });
const requireDatabase: MiddlewareHandler<AppEnv> = async (c, next) => {
  const { TURSO_DATABASE_URL, TURSO_AUTH_TOKEN } = c.env;
  if (!TURSO_DATABASE_URL || !TURSO_AUTH_TOKEN) {
    return c.json({ error: 'Database belum dikonfigurasi.' }, 503);
  }
  c.set('db', createDatabase(TURSO_DATABASE_URL, TURSO_AUTH_TOKEN));
  await next();
};
const addDatabaseIfConfigured: MiddlewareHandler<AppEnv> = async (c, next) => {
  const { TURSO_DATABASE_URL, TURSO_AUTH_TOKEN } = c.env;
  if (TURSO_DATABASE_URL && TURSO_AUTH_TOKEN) {
    c.set('db', createDatabase(TURSO_DATABASE_URL, TURSO_AUTH_TOKEN));
  }
  await next();
};

authRoutes.use('*', csrf());

authRoutes.use('/me', requireDatabase, requireSession);
authRoutes.use('/profile', requireDatabase, requireSession);
authRoutes.use('/logout', requireDatabase, requireSession);

authRoutes.get(
  '/google',
  createOAuthRateLimitMiddleware('google-start'),
  (c) => googleLoginController(c),
);
authRoutes.get(
  '/google/callback',
  createOAuthRateLimitMiddleware('google-callback'),
  addDatabaseIfConfigured,
  (c) => googleCallbackController(c),
);
authRoutes.get('/me', (c) => currentAccountController(c));
authRoutes.patch('/profile', zValidator('json', purposeSchema), (c) =>
  updatePurposeController(c, c.req.valid('json').purpose));
authRoutes.post('/logout', (c) => logoutController(c));
