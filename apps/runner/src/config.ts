import 'dotenv/config';
import { z } from 'zod';

const configSchema = z.object({
  API_BASE_URL: z.string().url(),
  RUNNER_ID: z.string().min(1),
  RUNNER_TOKEN: z.string().min(1),
  SCRAPER_MODE: z.enum(['cli', 'server']).default('cli'),
  SCRAPER_DOCKER_IMAGE: z.string().min(1).default('gosom/google-maps-scraper:v1.30.1'),
  SCRAPER_TIMEOUT_SECONDS: z.coerce.number().int().min(30).max(3600).default(900),
  JOB_POLL_SECONDS: z.coerce.number().int().min(1).max(300).default(12)
});

export const config = configSchema.parse(process.env);
