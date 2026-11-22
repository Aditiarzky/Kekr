import { Hono } from "hono";
import type { MiddlewareHandler } from "hono";
import { createDatabase } from "../db/index.js";
import { getRunnerStatus } from "../services/runner-status.service.js";
import {
  requireApprovedAccount,
  requireSession,
} from "../services/auth-middleware.js";
import { isSupportedDatabaseUrl } from "../services/health.service.js";
import type { AppEnv } from "../types.js";

export const runnerStatusRoutes = new Hono<AppEnv>();

const requireDatabase: MiddlewareHandler<AppEnv> = async (c, next) => {
  const { TURSO_DATABASE_URL, TURSO_AUTH_TOKEN } = c.env;
  if (!TURSO_DATABASE_URL || !TURSO_AUTH_TOKEN) {
    return c.json({ error: "Database belum dikonfigurasi." }, 503);
  }
  if (!isSupportedDatabaseUrl(TURSO_DATABASE_URL)) {
    return c.json(
      { error: "TURSO_DATABASE_URL harus memakai skema yang didukung." },
      503,
    );
  }
  c.set("db", createDatabase(TURSO_DATABASE_URL, TURSO_AUTH_TOKEN));
  await next();
};

runnerStatusRoutes.use(
  "*",
  requireDatabase,
  requireSession,
  requireApprovedAccount,
);

runnerStatusRoutes.get("/", async (c) =>
  c.json(await getRunnerStatus(c.get("db"))),
);
