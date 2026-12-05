import { HTTPException } from 'hono/http-exception';
import type { Context } from 'hono';
import {
  claimJob,
  completeJob,
  extendJob,
  failJob,
  heartbeat,
  ingestScrapeResults,
} from '../services/runner.service.js';
import { scrapeResultsSchema } from '../services/runner-results.schema.js';
import type { AppEnv } from '../types.js';

import { z } from 'zod';

export const heartbeatSchema = z.object({ version: z.string().max(40).optional() });
export const extendSchema = z.object({ seconds: z.number().int().min(60).max(3600).default(900) });
export const completeSchema = z.object({ result_count: z.number().int().nonnegative() });
export const failSchema = z.object({ error: z.string().min(1).max(2000), retryable: z.boolean() });

export async function heartbeatController(c: Context<AppEnv>, version?: string) {
  return c.json(await heartbeat(c.get('db'), c.get('runnerId'), version));
}

export async function claimJobController(c: Context<AppEnv>) {
  const job = await claimJob(c.get('db'), c.get('runnerId'));
  if (!job) return c.body(null, 204);
  return c.json({ job });
}

export async function extendJobController(c: Context<AppEnv>, id: number, seconds: number) {
  return c.json(await extendJob(c.get('db'), id, c.get('runnerId'), seconds));
}

export async function completeJobController(c: Context<AppEnv>, id: number, resultCount: number) {
  return c.json(await completeJob(c.get('db'), id, c.get('runnerId'), resultCount));
}

export async function failJobController(c: Context<AppEnv>, id: number, error: string, retryable: boolean) {
  return c.json(await failJob(c.get('db'), id, c.get('runnerId'), error, retryable));
}

export async function scrapeResultsController(
  c: Context<AppEnv>,
  id: number,
  body: z.infer<typeof scrapeResultsSchema>,
) {
  return c.json(await ingestScrapeResults(
    c.get('db'),
    id,
    c.get('runnerId'),
    body.places,
  ));
}

export function unimplementedJobDataController(kind: 'enrichment') {
  return () => {
    throw new HTTPException(501, {
      message: `Penyimpanan ${kind} belum diimplementasikan; lihat docs/RUNNER-OPERATIONS.md.`
    });
  };
}
