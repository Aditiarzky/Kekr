import { Context } from "hono";
import { z } from "zod";
import { AppEnv } from "../types";
import {
  AdminUserRoleError,
  createAdminReviewService,
  getAdminSettingsService,
  getAdminUsers,
  updateAdminSettingsService,
  updateAdminUserRoleService,
} from "../services/admin.service";
import { updateAdminSettingsSchema } from "../util/setting-config.js";
import {
  serializeAdminReview,
  serializeAdminUsersPage,
} from "./admin.response.js";

const adminUserRoleSchema = z
  .object({ role: z.enum(["user", "admin"]) })
  .strict();
const adminReviewSchema = z
  .object({
    decision: z.enum(["approved", "rejected", "suspended"]),
    note: z.string().max(500).nullable(),
  })
  .strict();

export async function findAdminUsers(c: Context<AppEnv>) {
  try {
    const status = c.req.query("status");
    const cursor = c.req.query("cursor");
    const limitParam = c.req.query("limit");
    const db = c.get("db");

    const limit = limitParam !== undefined ? Number(limitParam) : undefined;
    const result = await getAdminUsers({ status, cursor, limit }, db);
    return c.json({ ok: true, data: serializeAdminUsersPage(result) });
  } catch (error) {
    console.error("Error fetching admin users:", error);
    return c.json({ ok: false, error: "Failed to fetch admin users" });
  }
}

export async function updateAdminUserRole(c: Context<AppEnv>) {
  const userId = Number(c.req.param("id"));
  if (!Number.isSafeInteger(userId) || userId < 1) {
    return c.json({ ok: false, error: "ID pengguna tidak valid." }, 400);
  }

  const body = await c.req.json().catch(() => null);
  const parsedBody = adminUserRoleSchema.safeParse(body);
  if (!parsedBody.success) {
    return c.json(
      { ok: false, error: "Role harus berupa user atau admin." },
      400,
    );
  }

  try {
    const currentAdmin = c.get("authUser");
    const result = await updateAdminUserRoleService(
      c.get("db"),
      userId,
      currentAdmin.id,
      parsedBody.data.role,
    );
    return c.json({ ok: true, data: result });
  } catch (error) {
    if (error instanceof AdminUserRoleError) {
      return c.json(
        { ok: false, error: error.message },
        error.status,
      );
    }

    console.error("Error updating admin user role:", error);
    return c.json(
      { ok: false, error: "Gagal mengubah role pengguna." },
      500,
    );
  }
}

export async function createAdminReview(c: Context<AppEnv>) {
  const userId = Number(c.req.param("id"));
  if (!Number.isSafeInteger(userId) || userId < 1) {
    return c.json({ ok: false, error: "ID pengguna tidak valid." }, 400);
  }

  const body = await c.req.json().catch(() => null);
  const parsedBody = adminReviewSchema.safeParse(body);
  if (!parsedBody.success) {
    return c.json(
      { ok: false, error: "Keputusan atau catatan review tidak valid." },
      400,
    );
  }

  try {
    const db = c.get("db");
    const currentAdmin = c.get("authUser");
    const reviewerId = currentAdmin.id;

    const reviewResult = await createAdminReviewService(
      db,
      userId,
      parsedBody.data.decision,
      reviewerId,
      parsedBody.data.note,
    );
    if (reviewResult.length === 0) {
      return c.json({ ok: false, error: "Pengguna tidak ditemukan." }, 404);
    }
    return c.json({
      ok: true,
      data: reviewResult.map(serializeAdminReview),
    });
  } catch (error) {
    console.error("Error creating admin review:", error);
    if (
      error instanceof Error &&
      error.message === "Cannot review an admin user."
    ) {
      return c.json(
        { ok: false, error: "Akun administrator tidak dapat direview." },
        409,
      );
    }
    return c.json(
      { ok: false, error: "Gagal menyimpan keputusan review." },
      500,
    );
  }
}

export async function getAdminSettings(c: Context<AppEnv>) {
  try {
    const db = c.get("db");
    const settings = await getAdminSettingsService(db);
    return c.json({
      ok: true,
      data: settings.map(({ updatedAt, ...setting }) => ({
        ...setting,
        updated_at: updatedAt,
      })),
    });
  } catch (error) {
    console.error("Error fetching admin settings:", error);
    return c.json({ ok: false, error: "Failed to fetch admin settings" });
  }
}

export async function updateAdminSettings(c: Context<AppEnv>) {
  const settingsData = await c.req.json().catch(() => undefined);
  const parsedData = updateAdminSettingsSchema.safeParse(settingsData);
  if (!parsedData.success) {
    return c.json(
      { ok: false, error: "Data pengaturan tidak valid." },
      400,
    );
  }

  try {
    const db = c.get("db");
    const updatedSettings = await updateAdminSettingsService(
      db,
      parsedData.data,
    );
    return c.json({
      ok: true,
      data: updatedSettings.map(({ updatedAt, ...setting }) => ({
        ...setting,
        updated_at: updatedAt,
      })),
    });
  } catch (error) {
    console.error("Error updating admin settings:", error);
    return c.json({ ok: false, error: "Failed to update admin settings" });
  }
}
