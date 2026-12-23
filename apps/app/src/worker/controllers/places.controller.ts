import type { Context } from "hono";
import { getPlaceDetail, listPlaces, setPlaceWatch, unsetPlaceWatch } from "../services/places.service.js";
import type { AppEnv } from "../types.js";

type PlacesQuery = {
  region_code: string;
  category_id: number;
  website_type?: string;
  region_match?: "matched" | "unmatched" | "review";
  watched?: "true" | "false";
  q?: string;
  cursor?: string;
  limit?: number;
};

export async function getPlacesController(
  c: Context<AppEnv>,
  query: PlacesQuery,
) {
  const authUser = c.get("authUser");
  return c.json({
    ok: true,
    data: await listPlaces(c.get("db"), query, {
      userId: authUser.id,
      isAdmin: authUser.role === "admin",
    }),
  });
}

export async function getPlaceDetailController(
  c: Context<AppEnv>,
  id: number,
) {
  const authUser = c.get("authUser");
  return c.json({
    ok: true,
    data: await getPlaceDetail(c.get("db"), id, {
      userId: authUser.id,
      isAdmin: authUser.role === "admin",
    }),
  });
}

export async function postPlaceWatchController(c: Context<AppEnv>, id: number) {
  const authUser = c.get("authUser");
  return c.json({
    ok: true,
    data: await setPlaceWatch(c.get("db"), id, {
      userId: authUser.id,
      isAdmin: authUser.role === "admin",
    }),
  });
}

export async function deletePlaceWatchController(c: Context<AppEnv>, id: number) {
  const authUser = c.get("authUser");
  return c.json({
    ok: true,
    data: await unsetPlaceWatch(c.get("db"), id, {
      userId: authUser.id,
      isAdmin: authUser.role === "admin",
    }),
  });
}
