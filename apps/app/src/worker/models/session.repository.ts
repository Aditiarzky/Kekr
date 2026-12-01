import { and, eq, gt } from "drizzle-orm";
import type { Database } from "../db/index.js";
import { sessions, users } from "../db/schema.js";

export async function insertSession(
  db: Database,
  record: { id: string; userId: number; expiresAt: number; createdAt: number },
) {
  await db.insert(sessions).values(record).run();
}

export async function findActiveSessionById(
  db: Database,
  id: string,
  now: number,
) {
  return db
    .select({
      id: sessions.id,
      userId: sessions.userId,
      expiresAt: sessions.expiresAt,
      email: users.email,
      name: users.name,
      role: users.role,
      status: users.status,
      purpose: users.purpose,
      avatar_url: users.avatarUrl,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.id, id), gt(sessions.expiresAt, now)))
    .get();
}

export async function deleteSessionById(db: Database, id: string) {
  await db.delete(sessions).where(eq(sessions.id, id)).run();
}
