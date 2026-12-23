import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import type { MiddlewareHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import {
  getPlaceDetailController,
  getPlacesController,
  getPlacesExportController,
  postPlaceWatchController,
  deletePlaceWatchController,
} from "../controllers/places.controller.js";
import { createDatabase } from "../db/index.js";
import { requireApprovedAccount, requireSession } from "../services/auth-middleware.js";
import { isSupportedDatabaseUrl } from "../services/health.service.js";
import type { AppEnv } from "../types.js";
import { DIGITAL_TIERS } from "../util/digital-score.js";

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
  has_phone: z.literal("true").optional(),
  min_rating: z.coerce.number().min(0).max(5).optional(),
  incomplete: z.literal("true").optional(),
  location_uncertain: z.literal("true").optional(),
  tier: z.enum(DIGITAL_TIERS).optional(),
  sort: z.enum(["score_asc", "score_desc", "rating_desc", "reviews_desc", "name_asc"]).optional(),
  cursor: z.string().trim().min(1).max(1024).optional(),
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

// Harus didaftarkan sebelum "/:id".
placesRoutes.get(
  "/export",
  zValidator("query", placesQuerySchema.omit({ cursor: true, limit: true }), (result, c) => {
    if (!result.success) {
      return c.json({ ok: false, error: "Parameter ekspor tidak valid." }, 400);
    }
  }),
  (c) => getPlacesExportController(c, c.req.valid("query")),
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