import { Hono } from "hono";
import type { MiddlewareHandler } from "hono";
import { csrf } from "hono/csrf";
import { createDatabase } from "../db/index.js";
import { requireSession, requireAdmin } from "../services/auth-middleware.js";
import type { AppEnv } from "../types.js";
import {
  createAdminReview,
  findAdminUsers,
  getAdminSettings,
  updateAdminUserRole,
  updateAdminSettings,
} from "../controllers/admin.controlles.js";

export const adminRoutes = new Hono<AppEnv>();

const requireDatabase: MiddlewareHandler<AppEnv> = async (c, next) => {
  const { TURSO_DATABASE_URL, TURSO_AUTH_TOKEN } = c.env;
  if (!TURSO_DATABASE_URL || !TURSO_AUTH_TOKEN) {
    return c.json({ error: "Database belum dikonfigurasi." }, 503);
  }
  c.set("db", createDatabase(TURSO_DATABASE_URL, TURSO_AUTH_TOKEN));
  await next();
};

adminRoutes.use("*", csrf());
adminRoutes.use("*", requireDatabase, requireSession, requireAdmin);

adminRoutes.get("/health", (c) => {
  return c.json({ message: "Admin API healthy" });
});

adminRoutes.get("/users", (c) => {
  return findAdminUsers(c);
});

adminRoutes.patch("/users/:id/review", (c) => {
  return createAdminReview(c);
});

adminRoutes.patch("/users/:id/role", (c) => {
  return updateAdminUserRole(c);
});

adminRoutes.get("/settings", (c) => {
  return getAdminSettings(c);
});

adminRoutes.put("/settings", (c) => {
  return updateAdminSettings(c);
});
