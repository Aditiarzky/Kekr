import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { createDatabase } from './db/index.js';
import { healthRoutes } from './routes/health.routes.js';
import { runnerRoutes } from './routes/runner.routes.js';
import { isSupportedDatabaseUrl } from './services/health.service.js';
import { authRoutes } from './routes/auth.routes.js';
import { adminRoutes } from './routes/admin.routes.js';
import { runnerStatusRoutes } from './routes/runner-status.routes.js';
import { catalogRoutes } from './routes/catalog.routes.js';
import { requestRoutes } from './routes/request.routes.js';
import { placesRoutes } from './routes/places.routes.js';
import { monitoredRegionRoutes } from './routes/monitored-region.routes.js';
import type { AppEnv } from './types.js';

const app = new Hono<AppEnv>().basePath('/api');

app.use('/runner/*', async (c, next) => {
  const { TURSO_DATABASE_URL, TURSO_AUTH_TOKEN } = c.env;
  if (!TURSO_DATABASE_URL || !TURSO_AUTH_TOKEN) {
    throw new HTTPException(503, { message: 'Database belum dikonfigurasi.' });
  }
  if (!isSupportedDatabaseUrl(TURSO_DATABASE_URL)) {
    throw new HTTPException(503, { message: 'TURSO_DATABASE_URL harus memakai skema yang didukung, misalnya libsql://.' });
  }
  c.set('db', createDatabase(TURSO_DATABASE_URL, TURSO_AUTH_TOKEN));
  await next();
});

app.route('/health', healthRoutes);
app.route('/auth', authRoutes);
app.route('/admin', adminRoutes);
app.route('/runner', runnerRoutes);
app.route('/runner-status', runnerStatusRoutes);
app.route('/', catalogRoutes);
app.route('/requests', requestRoutes);
app.route('/places', placesRoutes);
app.route('/me/regions', monitoredRegionRoutes);

app.onError((error, c) => {
  if (error instanceof HTTPException) return c.json({ error: error.message }, error.status);
  console.error('API error', error);
  return c.json({ error: 'Terjadi kesalahan internal.' }, 500);
});

export { app };
