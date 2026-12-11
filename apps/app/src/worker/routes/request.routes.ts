import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import type { MiddlewareHandler } from "hono";
import { z } from "zod";
import { createDatabase } from "../db/index.js";
import {
  postRequestController,
  getRequestsController,
} from "../controllers/request.controller.js";
import {
  requireApprovedAccount,
  requireSession,
} from "../services/auth-middleware.js";
import { isSupportedDatabaseUrl } from "../services/health.service.js";
import type { AppEnv } from "../types.js";

export const requestRoutes = new Hono<AppEnv>();

requestRoutes.onError((error, c) => {
  if (error instanceof HTTPException) {
    return c.json({ ok: false, error: error.message }, error.status);
  }
  console.error("Request API error", error);
  return c.json({ ok: false, error: "Terjadi kesalahan internal." }, 500);
});

const requireDatabase: MiddlewareHandler<AppEnv> = async (c, next) => {
  const { TURSO_DATABASE_URL, TURSO_AUTH_TOKEN } = c.env;
  if (!TURSO_DATABASE_URL || !TURSO_AUTH_TOKEN) {
    return c.json({ ok: false, error: "Database belum dikonfigurasi." }, 503);
  }
  if (!isSupportedDatabaseUrl(TURSO_DATABASE_URL)) {
    return c.json(
      {
        ok: false,
        error: "TURSO_DATABASE_URL harus memakai skema yang didukung.",
      },
      503,
    );
  }
  c.set("db", createDatabase(TURSO_DATABASE_URL, TURSO_AUTH_TOKEN));
  await next();
};

requestRoutes.use("*", requireDatabase, requireSession, requireApprovedAccount);

const requestBodySchema = z
  .object({
    region_code: z.string().trim().min(1).max(32).optional(),
    regency_code: z.string().trim().min(1).max(32).optional(),
    category_id: z.coerce.number().int().positive(),
  })
  .strict()
  .refine((value) => !(value.region_code && value.regency_code), {
    message: "Gunakan region_code atau regency_code, bukan keduanya.",
  });

const requestListQuerySchema = z
  .object({
    cursor: z.string().trim().min(1).max(512).optional(),
    limit: z.coerce.number().int().min(1).max(50).optional(),
    status: z.enum(["queued", "running", "done", "failed"]).optional(),
    region_code: z.string().trim().min(1).max(32).optional(),
    category_id: z.coerce.number().int().positive().optional(),
  })
  .strict();

requestRoutes.get(
  "/",
  zValidator("query", requestListQuerySchema, (result, c) => {
    if (!result.success)
      return c.json(
        { ok: false, error: "Parameter daftar request tidak valid." },
        400,
      );
  }),
  (c) => getRequestsController(c, c.req.valid("query")),
);

requestRoutes.post(
  "/",
  zValidator("json", requestBodySchema, (result, c) => {
    if (!result.success) {
      return c.json(
        { ok: false, error: "Parameter request tidak valid." },
        400,
      );
    }
  }),
  (c) => postRequestController(c, c.req.valid("json")),
);
