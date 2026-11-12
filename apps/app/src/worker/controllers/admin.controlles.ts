import { Context } from "hono";
import { AppEnv } from "../types";
import { getAdminUsers } from "../services/admin.service";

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
