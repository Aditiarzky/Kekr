import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import type { MiddlewareHandler } from "hono";
import { z } from "zod";
import { createDatabase } from "../db/index.js";
import {
  deleteMonitoredRegionController,
  getMonitoredRegionsController,
  patchDefaultMonitoredRegionController,
  postMonitoredRegionController,
} from "../controllers/monitored-region.controller.js";
import { requireApprovedAccount, requireSession } from "../services/auth-middleware.js";
import { isSupportedDatabaseUrl } from "../services/health.service.js";
import type { AppEnv } from "../types.js";

export const monitoredRegionRoutes = new Hono<AppEnv>();

monitoredRegionRoutes.onError((error, c) => {
  if (error instanceof HTTPException) {
    const code = typeof error.cause === "string" ? error.cause : undefined;
    return c.json({ ok: false, ...(code ? { code } : {}), error: error.message }, error.status);
  }
  console.error("Monitored regions API error", error);
  return c.json({ ok: false, error: "Terjadi kesalahan internal." }, 500);
});

const requireDatabase: MiddlewareHandler<AppEnv> = async (c, next) => {
  const { TURSO_DATABASE_URL, TURSO_AUTH_TOKEN } = c.env;
  if (!TURSO_DATABASE_URL || !TURSO_AUTH_TOKEN) return c.json({ ok: false, error: "Database belum dikonfigurasi." }, 503);
  if (!isSupportedDatabaseUrl(TURSO_DATABASE_URL)) return c.json({ ok: false, error: "TURSO_DATABASE_URL harus memakai skema yang didukung." }, 503);
  c.set("db", createDatabase(TURSO_DATABASE_URL, TURSO_AUTH_TOKEN));
  await next();
};

monitoredRegionRoutes.use("*", requireDatabase, requireSession, requireApprovedAccount);

const regionParam = z.object({ code: z.string().trim().min(1).max(32) });
const bodySchema = z.object({ region_code: z.string().trim().min(1).max(32) }).strict();

monitoredRegionRoutes.get("/", (c) => getMonitoredRegionsController(c));
monitoredRegionRoutes.post(
  "/",
  zValidator("json", bodySchema, (result, c) => result.success ? undefined : c.json({ ok: false, error: "Body wilayah pantauan tidak valid." }, 400)),
  (c) => postMonitoredRegionController(c, c.req.valid("json")),
);
monitoredRegionRoutes.patch(
  "/:code/default",
  zValidator("param", regionParam),
  (c) => patchDefaultMonitoredRegionController(c, c.req.valid("param").code),
);
monitoredRegionRoutes.delete(
  "/:code",
  zValidator("param", regionParam),
  (c) => deleteMonitoredRegionController(c, c.req.valid("param").code),
);
