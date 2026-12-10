import { HTTPException } from "hono/http-exception";
import type { Database } from "../db/index.js";
import { findUserRequestedJobs } from "../models/request.repository.js";
import { decodeCursor, encodeCursor } from "../util/cursor.js";

const MAX_LIMIT = 50;

type RequestCursor = { createdAt: number; id: number };

export async function listUserRequests(
  db: Database,
  userId: number,
  query: { cursor?: string; limit?: number },
) {
  const limit = query.limit ?? 20;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw new HTTPException(400, { message: "Limit harus berada antara 1 dan 50." });
  }

  const cursor = query.cursor ? decodeRequestCursor(query.cursor) : null;
  const rows = await findUserRequestedJobs(db, userId, cursor, limit);
  const hasNextPage = rows.length > limit;
  const items = hasNextPage ? rows.slice(0, limit) : rows;
  const last = items[items.length - 1];

  return {
    items: items.map((row) => ({
      id: row.id,
      status: row.status,
      type: row.type,
      result_count: row.resultCount,
      error: row.error,
      created_at: row.createdAt,
      started_at: row.startedAt,
      finished_at: row.finishedAt,
      coverage: {
        id: row.coverageId,
        category_id: row.categoryId,
        category_slug: row.categorySlug,
        category_name: row.categoryName,
        region_code: row.regionCode,
        region_name: row.regionName,
        regency_code: row.regencyCode,
      },
    })),
    next_cursor: hasNextPage && last
      ? encodeCursor({ createdAt: last.createdAt, id: last.id })
      : null,
    has_next_page: hasNextPage,
  };
}

function decodeRequestCursor(value: string): RequestCursor {
  let cursor: Partial<RequestCursor>;
  try {
    cursor = decodeCursor<Partial<RequestCursor>>(value);
  } catch {
    throw new HTTPException(400, { message: "Cursor request tidak valid." });
  }
  const createdAt = cursor.createdAt;
  const id = cursor.id;
  if (
    typeof createdAt !== "number" ||
    typeof id !== "number" ||
    !Number.isSafeInteger(createdAt) ||
    !Number.isSafeInteger(id) ||
    createdAt < 0 ||
    id < 1
  ) {
    throw new HTTPException(400, { message: "Cursor request tidak valid." });
  }
  return { createdAt, id };
}
