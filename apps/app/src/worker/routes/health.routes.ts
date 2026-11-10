import { Hono } from 'hono';
import { databaseHealthController, healthController } from '../controllers/health.controller.js';
import type { AppEnv } from '../types.js';

export const healthRoutes = new Hono<AppEnv>()
  .get('/', (c) => healthController(c))
  .get('/database', (c) => databaseHealthController(c));
