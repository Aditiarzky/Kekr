import type { Context } from "hono";
import { getPlaceDetail, listPlaces } from "../services/places.service.js";
import type { AppEnv } from "../types.js";

type PlacesQuery = {
  region_code: string;
  category_id: number;
  website_type?: string;
  region_match?: "matched" | "unmatched" | "review";
  cursor?: string;
  limit?: number;
};

export async function getPlacesController(
  c: Context<AppEnv>,
  query: PlacesQuery,
) {
  return c.json({ ok: true, data: await listPlaces(c.get("db"), query) });
}

export async function getPlaceDetailController(
  c: Context<AppEnv>,
  id: number,
) {
  return c.json({ ok: true, data: await getPlaceDetail(c.get("db"), id) });
}
