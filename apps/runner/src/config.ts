import 'dotenv/config';
import { z } from 'zod';

const configSchema = z.object({
  API_BASE_URL: z.string().url(),
  RUNNER_ID: z.string().min(1),
  RUNNER_TOKEN: z.string().min(1),
  SCRAPER_MODE: z.enum(['cli', 'server']).default('cli'),
  JOB_POLL_SECONDS: z.coerce.number().int().min(1).max(300).default(12)
});

export const config = configSchema.parse(process.env);
