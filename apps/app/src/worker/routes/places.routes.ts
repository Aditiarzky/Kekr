import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import type { MiddlewareHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import {
  getPlaceDetailController,
  getPlacesController,
  postPlaceWatchController,
  deletePlaceWatchController,
} from "../controllers/places.controller.js";
import { createDatabase } from "../db/index.js";
import { requireApprovedAccount, requireSession } from "../services/auth-middleware.js";
import { isSupportedDatabaseUrl } from "../services/health.service.js";
import type { AppEnv } from "../types.js";

export const placesRoutes = new Hono<AppEnv>();

placesRoutes.onError((error, c) => {
  if (error instanceof HTTPException) {
    return c.json({ ok: false, error: error.message }, error.status);
  }
  console.error("Places API error", error);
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

placesRoutes.use("*", requireDatabase, requireSession, requireApprovedAccount);

const placesQuerySchema = z.object({
  region_code: z.string().trim().min(1).max(32),
  category_id: z.coerce.number().int().positive(),
  q: z.string().trim().min(1).max(120).optional(),
  watched: z.enum(["true", "false"]).optional(),
  website_type: z.enum([
    "none",
    "website",
    "instagram",
    "facebook",
    "tiktok",
    "whatsapp",
    "linkinbio",
    "marketplace",
    "other",
  ]).optional(),
  region_match: z.enum(["matched", "unmatched", "review"]).optional(),
  cursor: z.string().trim().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
}).strict();

placesRoutes.get(
  "/",
  zValidator("query", placesQuerySchema, (result, c) => {
    if (!result.success) {
      return c.json({ ok: false, error: "Parameter query tempat tidak valid." }, 400);
    }
  }),
  (c) => getPlacesController(c, c.req.valid("query")),
);

placesRoutes.get(
  "/:id",
  zValidator("param", z.object({ id: z.coerce.number().int().positive() })),
  (c) => getPlaceDetailController(c, c.req.valid("param").id),
);

const placeWatchParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

placesRoutes.post(
  "/:id/watch",
  zValidator("param", placeWatchParamSchema),
  (c) => postPlaceWatchController(c, c.req.valid("param").id),
);

placesRoutes.delete(
  "/:id/watch",
  zValidator("param", placeWatchParamSchema),
  (c) => deletePlaceWatchController(c, c.req.valid("param").id),
);