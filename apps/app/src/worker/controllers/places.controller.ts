import type { Context } from "hono";
import {
  exportPlaces,
  getPlaceDetail,
  listPlaces,
  setPlaceWatch,
  unsetPlaceWatch,
  type PlaceListFilters,
} from "../services/places.service.js";
import type { AppEnv } from "../types.js";

type PlacesQuery = PlaceListFilters & { cursor?: string; limit?: number };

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

export async function getPlacesExportController(c: Context<AppEnv>, query: PlaceListFilters) {
  const authUser = c.get("authUser");
  const csv = await exportPlaces(c.get("db"), query, {
    userId: authUser.id,
    isAdmin: authUser.role === "admin",
  });
  return c.body(csv, 200, {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="data-usaha.csv"',
  });
}
