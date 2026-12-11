import { HTTPException } from "hono/http-exception";
import type { Database } from "../db/index.js";
import {
  countUsageInPeriod,
  findUserRequestCategories,
  findUserRequestCounts,
  findUserRequestedJobs,
  getSetting,
  getUserMonthlyRequestQuota,
  type RequestListFilters,
} from "../models/request.repository.js";
import { decodeCursor, encodeCursor } from "../util/cursor.js";

const MAX_LIMIT = 50;

type RequestCursor = {
  createdAt: number;
  id: number;
  status: RequestListFilters["status"] | null;
  regionCode: string | null;
  categoryId: number | null;
};

export async function listUserRequests(
  db: Database,
  userId: number,
  userRole: "user" | "admin",
  query: {
    cursor?: string;
    limit?: number;
    status?: RequestListFilters["status"];
    region_code?: string;
    category_id?: number;
  },
) {
  const limit = query.limit ?? 20;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw new HTTPException(400, { message: "Limit harus berada antara 1 dan 50." });
  }

  const filters: RequestListFilters = {
    status: query.status,
    regionCode: query.region_code,
    categoryId: query.category_id,
  };
  const cursor = query.cursor ? decodeRequestCursor(query.cursor, filters) : null;
  const period = new Date().toISOString().slice(0, 7);
  const [rows, counts, requestCategories, used, configuredLimit, userLimit] = await Promise.all([
    findUserRequestedJobs(db, userId, filters, cursor, limit),
    findUserRequestCounts(db, userId),
    findUserRequestCategories(db, userId),
    countUsageInPeriod(db, userId, "data_request", period),
    getSetting(db, "quota.data_request.monthly"),
    getUserMonthlyRequestQuota(db, userId),
  ]);
  const configuredQuota = Number(configuredLimit);
  const fallbackQuota = Number.isSafeInteger(configuredQuota) && configuredQuota >= 0
    ? configuredQuota
    : 10;
  const quotaLimit = userRole === "admin" ? null : userLimit ?? fallbackQuota;
  const summary = {
    period,
    quota: {
      limit: quotaLimit,
      used,
      remaining: quotaLimit === null ? null : Math.max(0, quotaLimit - used),
      unlimited: userRole === "admin",
    },
    counts: {
      total: Number(counts?.total ?? 0),
      queued: Number(counts?.queued ?? 0),
      running: Number(counts?.running ?? 0),
      done: Number(counts?.done ?? 0),
      failed: Number(counts?.failed ?? 0),
    },
    categories: requestCategories.map((category) => ({
      id: category.id,
      slug: category.slug,
      name: category.name,
      count: Number(category.count),
    })),
  };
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
      ? encodeCursor({
          createdAt: last.createdAt,
          id: last.id,
          status: filters.status ?? null,
          regionCode: filters.regionCode ?? null,
          categoryId: filters.categoryId ?? null,
        })
      : null,
    has_next_page: hasNextPage,
    summary,
  };
}

function decodeRequestCursor(value: string, filters: RequestListFilters): RequestCursor {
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
    id < 1 ||
    cursor.status !== (filters.status ?? null) ||
    cursor.regionCode !== (filters.regionCode ?? null) ||
    cursor.categoryId !== (filters.categoryId ?? null)
  ) {
    throw new HTTPException(400, { message: "Cursor request tidak valid." });
  }
  return {
    createdAt,
    id,
    status: cursor.status ?? null,
    regionCode: cursor.regionCode ?? null,
    categoryId: cursor.categoryId ?? null,
  };
}
