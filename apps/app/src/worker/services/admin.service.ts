import { and, eq, lt, or, SQL } from "drizzle-orm";
import { users } from "../db/schema";
import {
  findAdminUsers,
  createAdminReviewRepo,
} from "../models/user.repository";
import { Database } from "../db";
import {
  getAdminSettingsRepo,
  updateAdminSettingsRepo,
} from "../models/setting.repository";
import {
  ADMIN_SETTING_DEFINITIONS,
  AdminSettingKey,
  updateAdminSettingsSchema,
} from "../util/setting-config";

const VALID_STATUSES = ["pending", "approved", "rejected"] as const;
const MAX_LIMIT = 50;

interface adminUserQuery {
  status?: string;
  cursor?: string;
  limit?: number;
}

export type adminSettingsBody = {
  [K in AdminSettingKey]?: number | string;
};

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
  const currentPeriod = new Date().toISOString().slice(0, 7); 
  const rows = await findAdminUsers(db, whereClause, limit, currentPeriod);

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
    items: data,
    nextCursor,
    hasNextPage,
  };
}

export async function createAdminReviewService(
  db: Database,
  userId: number,
  decision: "approved" | "rejected" | "suspended",
  reviewerId: number,
  note: string | null,
) {
  if (!userId || !reviewerId) {
    throw new Error("User ID and Reviewer ID must be provided");
  }
  if (
    decision !== "approved" &&
    decision !== "rejected" &&
    decision !== "suspended"
  ) {
    throw new Error(
      "Decision must be either 'approved', 'rejected', or 'suspended'",
    );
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

export async function getAdminSettingsService(db: Database) {
  const rows = await getAdminSettingsRepo(db);
  const dbMap = new Map(rows.map((row) => [row.key, row]));

  const data = Object.entries(ADMIN_SETTING_DEFINITIONS).map(([key, def]) => {
    const row = dbMap.get(key);
    return {
      key,
      value: row ? Number(row.value) : def.default,
      description: row ? row.description : def.description,
      updatedAt: row ? row.updatedAt : null,
    };
  });
  return data;
}

export async function updateAdminSettingsService(
  db: Database,
  settingsData: adminSettingsBody,
) {
  try {
    const parsedData = updateAdminSettingsSchema.safeParse(settingsData);
    if (!parsedData.success) {
      throw new Error(parsedData.error.message);
    }

    const settingsToUpdate = Object.entries(parsedData.data).map(
      ([key, value]) => ({
        key: key as AdminSettingKey,
        value: String(value), // Ensure value is a string for the repository
      }),
    );

    const result = await updateAdminSettingsRepo(db, settingsToUpdate);
    return result;
  } catch (error) {
    throw new Error("Invalid settings data");
  }
}
