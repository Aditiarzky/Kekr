import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import type { MiddlewareHandler } from "hono";
import { z } from "zod";
import { createDatabase } from "../db/index.js";
import {
  getCategoriesController,
  getCoverageController,
  getRegionsController,
  postCategoryController,
} from "../controllers/catalog.controller.js";
import {
  requireApprovedAccount,
  requireSession,
} from "../services/auth-middleware.js";
import { isSupportedDatabaseUrl } from "../services/health.service.js";
import type { AppEnv } from "../types.js";

export const catalogRoutes = new Hono<AppEnv>();

catalogRoutes.onError((error, c) => {
  if (error instanceof HTTPException) {
    return c.json({ ok: false, error: error.message }, error.status);
  }
  console.error("Catalog API error", error);
  return c.json({ ok: false, error: "Terjadi kesalahan internal." }, 500);
});

const requireDatabase: MiddlewareHandler<AppEnv> = async (c, next) => {
  const { TURSO_DATABASE_URL, TURSO_AUTH_TOKEN } = c.env;
  if (!TURSO_DATABASE_URL || !TURSO_AUTH_TOKEN) {
    return c.json({ ok: false, error: "Database belum dikonfigurasi." }, 503);
  }
  if (!isSupportedDatabaseUrl(TURSO_DATABASE_URL)) {
    return c.json(
      { ok: false, error: "TURSO_DATABASE_URL harus memakai skema yang didukung." },
      503,
    );
  }

  c.set("db", createDatabase(TURSO_DATABASE_URL, TURSO_AUTH_TOKEN));
  await next();
};

catalogRoutes.use("*", requireDatabase, requireSession, requireApprovedAccount);

const regionsQuerySchema = z.object({
  parent: z.string().trim().min(1).max(32).optional(),
  q: z.string().trim().min(1).max(64).optional(),
  level: z.enum(["1", "2", "3"]).optional(),
}).strict();

const coverageQuerySchema = z.object({
  category_id: z.coerce.number().int().positive(),
  region_code: z.string().trim().min(1).max(32),
}).strict();

catalogRoutes.get(
  "/regions",
  zValidator("query", regionsQuerySchema, (result, c) => {
    if (!result.success) {
      return c.json({ ok: false, error: "Parameter query wilayah tidak valid." }, 400);
    }
  }),
  (c) => getRegionsController(c, c.req.valid("query")),
);

const categoriesQuerySchema = z.object({
  q: z.string().trim().min(1).max(64).optional(),
}).strict();

const categoryBodySchema = z.object({
  name: z.string().trim().min(2).max(80),
}).strict();

catalogRoutes.get(
  "/categories",
  zValidator("query", categoriesQuerySchema, (result, c) => {
    if (!result.success) {
      return c.json(
        { ok: false, error: "Parameter query kategori tidak valid." },
        400,
      );
    }
  }),
  (c) => getCategoriesController(c, c.req.valid("query")),
);

catalogRoutes.post(
  "/categories",
  zValidator("json", categoryBodySchema, (result, c) => {
    if (!result.success) {
      return c.json({ ok: false, error: "Nama kategori tidak valid." }, 400);
    }
  }),
  (c) => postCategoryController(c, c.req.valid("json")),
);

catalogRoutes.get(
  "/coverage",
  zValidator("query", coverageQuerySchema, (result, c) => {
    if (!result.success) {
      return c.json({ ok: false, error: "Parameter query coverage tidak valid." }, 400);
    }
  }),
  (c) => getCoverageController(c, c.req.valid("query")),
);
