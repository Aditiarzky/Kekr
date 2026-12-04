import { and, eq, lt, or } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { users } from "../db/schema.js";
import {
  findAdminUsers,
  createAdminReviewRepo,
  findAdminUserRoleRepo,
  updateAdminUserRoleRepo,
} from "../models/user.repository.js";
import type { Database } from "../db/index.js";
import {
  getAdminSettingsRepo,
  updateAdminSettingsRepo,
} from "../models/setting.repository.js";
import {
  ADMIN_SETTING_DEFINITIONS,
  type AdminSettingKey,
  updateAdminSettingsSchema,
} from "../util/setting-config.js";

const VALID_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "suspended",
] as const;
const MAX_LIMIT = 50;
type AdminUserStatus = (typeof VALID_STATUSES)[number];

function isAdminUserStatus(status: string): status is AdminUserStatus {
  return VALID_STATUSES.some((validStatus) => validStatus === status);
}

interface adminUserQuery {
  status?: string;
  cursor?: string;
  limit?: number;
}

export type adminSettingsBody = {
  [K in AdminSettingKey]?: number | string;
};

function encodeCursor(payload: {
  createdAt: number;
  id: number;
}): string {
  return Buffer.from(JSON.stringify(payload)).toString("base64url");
}

function decodeCursor(cursor: string): {
  createdAt: number;
  id: number;
} {
  try {
    const json = Buffer.from(cursor, "base64url").toString("utf-8");
    const parsed = JSON.parse(json);

    if (
      !Number.isSafeInteger(parsed.createdAt) ||
      !Number.isSafeInteger(parsed.id) ||
      parsed.id < 1
    ) {
      throw new Error("Invalid cursor structure");
    }

    return { createdAt: parsed.createdAt, id: parsed.id };
  } catch {
    throw new Error("VALIDATION_ERROR: Format cursor tidak valid");
  }
}

export async function getAdminUsers(query: adminUserQuery, db: Database) {
  //validasi query status
  if (query.status && !isAdminUserStatus(query.status)) {
    throw new Error(`Invalid status: ${query.status}`);
  }
  //validasi query limit
  const limit = query.limit ?? 10;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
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
        lt(users.createdAt, decoded.createdAt),
        and(
          lt(users.id, decoded.id),
          eq(users.createdAt, decoded.createdAt),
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
          createdAt: lastItem.createdAt,
          id: lastItem.id,
        })
      : null;

  return {
    items: data,
    nextCursor,
    hasNextPage,
  };
}

type AdminUserRole = "user" | "admin";
type AdminUserRoleErrorStatus = 403 | 404 | 409;

export class AdminUserRoleError extends Error {
  constructor(
    message: string,
    readonly status: AdminUserRoleErrorStatus,
  ) {
    super(message);
    this.name = "AdminUserRoleError";
  }
}

export async function updateAdminUserRoleService(
  db: Database,
  userId: number,
  actorId: number,
  role: AdminUserRole,
) {
  if (userId === actorId) {
    throw new AdminUserRoleError(
      "Anda tidak dapat mengubah role akun sendiri.",
      403,
    );
  }

  const currentUser = await findAdminUserRoleRepo(db, userId);
  if (!currentUser) {
    throw new AdminUserRoleError("Pengguna tidak ditemukan.", 404);
  }

  if (currentUser.role === role) {
    return currentUser;
  }

  if (role === "admin" && currentUser.status !== "approved") {
    throw new AdminUserRoleError(
      "Hanya pengguna yang disetujui yang dapat menjadi administrator.",
      409,
    );
  }

  const updatedUser = await updateAdminUserRoleRepo(db, userId, role);
  if (updatedUser) {
    return updatedUser;
  }

  const latestUser = await findAdminUserRoleRepo(db, userId);
  if (!latestUser) {
    throw new AdminUserRoleError("Pengguna tidak ditemukan.", 404);
  }
  if (latestUser.role === role) {
    return latestUser;
  }
  if (role === "user" && latestUser.role === "admin") {
    throw new AdminUserRoleError(
      "Administrator aktif terakhir tidak dapat diturunkan rolenya.",
      409,
    );
  }
  if (role === "admin" && latestUser.status !== "approved") {
    throw new AdminUserRoleError(
      "Hanya pengguna yang disetujui yang dapat menjadi administrator.",
      409,
    );
  }

  throw new AdminUserRoleError(
    "Role pengguna berubah bersamaan. Muat ulang data lalu coba lagi.",
    409,
  );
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
