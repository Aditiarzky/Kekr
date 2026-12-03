import { and, desc, eq, inArray, SQL } from "drizzle-orm";
import type { Database } from "../db/index.js";
import { users } from "../db/schema.js";
import { nowEpoch } from "../util/time-config.js";

export type GoogleUserRecord = {
  sub: string;
  email: string;
  name: string;
  picture: string | null;
};

export async function findUserByGoogleSub(db: Database, googleSub: string) {
  return db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.googleSub, googleSub))
    .get();
}

export async function updateUserPurpose(
  db: Database,
  userId: number,
  purpose: string,
) {
  const result = await db
    .update(users)
    .set({
      purpose: purpose,
      updatedAt: nowEpoch(),
    })
    .where(
      and(eq(users.id, userId), inArray(users.status, ["pending", "approved"])),
    )
    .run();
  return result.rowsAffected;
}

export async function findOrCreateGoogleUser(
  db: Database,
  identity: GoogleUserRecord,
  adminEmail?: string,
) {
  const normalizedAdminEmail = adminEmail?.trim().toLowerCase();
  const isInitialAdmin =
    Boolean(normalizedAdminEmail) &&
    identity.email.toLowerCase() === normalizedAdminEmail;
  const existing = await findUserByGoogleSub(db, identity.sub);
  if (existing) {
    if (isInitialAdmin) await ensureInitialAdmin(db, existing.id);
    return existing;
  }

  try {
    const created = await db
      .insert(users)
      .values({
        googleSub: identity.sub,
        email: identity.email,
        name: identity.name,
        avatarUrl: identity.picture,
        ...(isInitialAdmin ? { role: "admin", status: "approved" } : {}),
      })
      .returning({ id: users.id })
      .get();
    return created;
  } catch {
    // Concurrent callbacks can race on the unique Google subject constraint.
    const concurrent = await findUserByGoogleSub(db, identity.sub);
    if (concurrent) {
      if (isInitialAdmin) await ensureInitialAdmin(db, concurrent.id);
      return concurrent;
    }
    throw new Error("Google user record could not be created.");
  }
}

async function ensureInitialAdmin(db: Database, userId: number) {
  await db
    .update(users)
    .set({ role: "admin", status: "approved" })
    .where(eq(users.id, userId))
    .run();
}

export async function findAdminUsers(
  db: Database,
  whereClause: SQL | undefined,
  limit: number,
) {
  return db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      avatarUrl: users.avatarUrl,
      role: users.role,
      status: users.status,
      purpose: users.purpose,
      reviewedAt: users.reviewedAt,
      reviewedBy: users.reviewedBy,
      reviewNote: users.reviewNote,
      updatedAt: users.updatedAt,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(whereClause)
    .orderBy(desc(users.createdAt), desc(users.id))
    .limit(limit);
}

export async function createAdminReviewRepo(
  db: Database,
  userId: number,
  decision: "approved" | "rejected" | "suspended",
  reviewerId: number,
  note: string | null,
) {
  const user = await db
    .select({ id: users.id, role: users.role })
    .from(users)
    .where(eq(users.id, userId))
    .get();

  if (user?.role === "admin") {
    throw new Error("Cannot review an admin user.");
  }

  return db
    .update(users)
    .set({
      status: decision,
      reviewedAt: nowEpoch(),
      reviewedBy: reviewerId,
      reviewNote: note,
    })
    .where(eq(users.id, userId))
    .returning({
      id: users.id,
      email: users.email,
      name: users.name,
      avatarUrl: users.avatarUrl,
      role: users.role,
      status: users.status,
      purpose: users.purpose,
      reviewedAt: users.reviewedAt,
      reviewedBy: users.reviewedBy,
      reviewNote: users.reviewNote,
      createdAt: users.createdAt,
    });
}
