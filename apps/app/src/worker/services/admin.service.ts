import { and, eq, lt, or, SQL } from "drizzle-orm";
import { users } from "../db/schema";
import {
  findAdminUsers,
  createAdminReviewRepo,
} from "../models/user.repository";
import { Database } from "../db";

const VALID_STATUSES = ["pending", "approved", "rejected"] as const;
const MAX_LIMIT = 50;

interface adminUserQuery {
  status?: string;
  cursor?: string;
  limit?: number;
}

function encodeCursor(payload: {
  createdAt: Date;
  id: string | number;
}): string {
  return Buffer.from(JSON.stringify(payload)).toString("base64url");
}

function decodeCursor(cursor: string): {
  createdAt: Date;
  id: string | number;
} {
  try {
    const json = Buffer.from(cursor, "base64url").toString("utf-8");
    const parsed = JSON.parse(json);
    const date = new Date(parsed.createdAt);

    if (!parsed.id || Number.isNaN(date.getTime())) {
      throw new Error("Invalid cursor structure");
    }

    return { createdAt: date, id: parsed.id };
  } catch {
    throw new Error("VALIDATION_ERROR: Format cursor tidak valid");
  }
}

export async function getAdminUsers(query: adminUserQuery, db: Database) {
  //validasi query status
  if (query.status && !VALID_STATUSES.includes(query.status as any)) {
    throw new Error(`Invalid status: ${query.status}`);
  }
  //validasi query limit
  const limit = query.limit ?? 10;
  if (limit && (limit < 1 || limit > MAX_LIMIT)) {
    throw new Error(
      `Invalid limit: ${limit}. Must be between 1 and ${MAX_LIMIT}`,
    );
  }
  const conditions: SQL[] = [];

  if (query.status) {
    conditions.push(eq(users.status, query.status));
  }

  //decode cursor

  if (query.cursor) {
    const decoded = decodeCursor(query.cursor);
    conditions.push(
      or(
        lt(users.createdAt, decoded.createdAt.getTime()),
        and(
          lt(users.id, Number(decoded.id)),
          eq(users.createdAt, decoded.createdAt.getTime()),
        ),
      )!,
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const rows = await findAdminUsers(db, whereClause, limit);

  const hasNextPage = rows.length > limit;
  const data = hasNextPage ? rows.slice(0, limit) : rows;
  const lastItem = data[data.length - 1];

  const nextCursor =
    hasNextPage && lastItem
      ? encodeCursor({
          createdAt: new Date(lastItem.createdAt),
          id: lastItem.id,
        })
      : null;

  return {
    data,
    nextCursor,
    hasNextPage,
  };
}

export async function createAdminReviewService(
  db: Database,
  userId: number,
  decision: "approved" | "rejected",
  reviewerId: number,
  note: string | null,
) {
  if (!userId || !reviewerId) {
    throw new Error("User ID and Reviewer ID must be provided");
  }
  if (decision !== "approved" && decision !== "rejected") {
    throw new Error("Decision must be either 'approved' or 'rejected'");
  }

  if (note && note.length > 500) {
    throw new Error("Note must be 500 characters or less");
  }

  const reviewResult = await createAdminReviewRepo(
    db,
    userId,
    decision,
    reviewerId,
    note,
  );
  return reviewResult;
}
