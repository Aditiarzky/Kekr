import { eq } from 'drizzle-orm';
import type { Database } from '../db/index.js';
import { runners } from '../db/schema.js';

export async function findRunner(db: Database, id: string) {
  return db.select({ id: runners.id, tokenHash: runners.tokenHash })
    .from(runners).where(eq(runners.id, id)).get();
}

export async function updateHeartbeat(db: Database, id: string, version: string | undefined, now: number) {
  return db.update(runners)
    .set({ lastSeenAt: now, version: version ?? null })
    .where(eq(runners.id, id)).run();
}
