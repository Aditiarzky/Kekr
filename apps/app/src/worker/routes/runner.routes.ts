import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import {
  claimJobController,
  completeJobController,
  completeSchema,
  extendJobController,
  extendSchema,
  failJobController,
  failSchema,
  heartbeatController,
  heartbeatSchema,
  scrapeResultsController,
  unimplementedJobDataController
} from '../controllers/runner.controller.js';
import { authenticateRunner } from '../services/runner-auth.service.js';
import { scrapeResultsSchema } from '../services/runner-results.schema.js';
import type { AppEnv } from '../types.js';

export const runnerRoutes = new Hono<AppEnv>();

runnerRoutes.use('*', async (c, next) => {
  const runnerId = c.req.header('X-Runner-Id');
  const token = c.req.header('Authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!runnerId || !token || !await authenticateRunner(c.get('db'), runnerId, token)) {
    throw new HTTPException(401, { message: 'Autentikasi runner tidak valid.' });
  }
  c.set('runnerId', runnerId);
  await next();
});

runnerRoutes.post('/heartbeat', zValidator('json', heartbeatSchema), (c) =>
  heartbeatController(c, c.req.valid('json').version));
runnerRoutes.post('/jobs/claim', (c) => claimJobController(c));
runnerRoutes.post('/jobs/:id/extend', zValidator('json', extendSchema), (c) =>
  extendJobController(c, parseJobId(c.req.param('id')), c.req.valid('json').seconds));
runnerRoutes.post('/jobs/:id/complete', zValidator('json', completeSchema), (c) =>
  completeJobController(c, parseJobId(c.req.param('id')), c.req.valid('json').result_count));
runnerRoutes.post('/jobs/:id/fail', zValidator('json', failSchema), (c) => {
  const body = c.req.valid('json');
  return failJobController(c, parseJobId(c.req.param('id')), body.error, body.retryable);
});
runnerRoutes.post(
  '/jobs/:id/results',
  bodyLimit({ maxSize: 256 * 1024 }),
  zValidator('json', scrapeResultsSchema),
  (c) => scrapeResultsController(
    c,
    parseJobId(c.req.param('id')),
    c.req.valid('json'),
  ),
);
runnerRoutes.post('/jobs/:id/enrichment', unimplementedJobDataController('enrichment'));

function parseJobId(value: string): number {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw new HTTPException(400, { message: 'ID job tidak valid.' });
  return id;
}
