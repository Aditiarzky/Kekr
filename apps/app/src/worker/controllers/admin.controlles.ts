import { Context } from "hono";
import { AppEnv } from "../types";
import {
  createAdminReviewService,
  getAdminSettingsService,
  getAdminUsers,
  updateAdminSettingsService,
} from "../services/admin.service";

export async function findAdminUsers(c: Context<AppEnv>) {
  try {
    const status = c.req.query("status");
    const cursor = c.req.query("cursor");
    const limitParam = c.req.query("limit");
    const db = c.get("db");

    const limit = limitParam !== undefined ? Number(limitParam) : undefined;
    const result = await getAdminUsers({ status, cursor, limit }, db);
    return c.json({ ok: true, data: result });
  } catch (error) {
    console.error("Error fetching admin users:", error);
    return c.json({ ok: false, error: "Failed to fetch admin users" });
  }
}

export async function createAdminReview(c: Context<AppEnv>) {
  try {
    const { decision, note } = await c.req.json();
    const db = c.get("db");
    const currentAdmin = c.get("authUser");
    const reviewerId = currentAdmin?.id;

    const userIdParam = c.req.param("id");
    const userId = Number(userIdParam);

    const reviewResult = await createAdminReviewService(
      db,
      userId,
      decision,
      reviewerId,
      note,
    );
    return c.json({ ok: true, data: reviewResult });
  } catch (error) {
    console.error("Error creating admin review:", error);
    return c.json({ ok: false, error: "Failed to create admin review" });
  }
}

export async function getAdminSettings(c: Context<AppEnv>) {
  try {
    const db = c.get("db");
    const settings = await getAdminSettingsService(db);
    return c.json({ ok: true, data: settings });
  } catch (error) {
    console.error("Error fetching admin settings:", error);
    return c.json({ ok: false, error: "Failed to fetch admin settings" });
  }
}

export async function updateAdminSettings(c: Context<AppEnv>) {
  try {
    const db = c.get("db");
    const settingsData = await c.req.json();
    const updatedSettings = await updateAdminSettingsService(db, settingsData);
    return c.json({ ok: true, data: updatedSettings });
  } catch (error) {
    console.error("Error updating admin settings:", error);
    return c.json({ ok: false, error: "Failed to update admin settings" });
  }
}
