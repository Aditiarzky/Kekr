import type { Context } from "hono";
import {
  getCategories,
  getCoverage,
  getRegions,
} from "../services/catalog.service.js";
import type { AppEnv } from "../types.js";

export async function getRegionsController(
  c: Context<AppEnv>,
  query: { parent?: string },
) {
  return c.json({ ok: true, data: await getRegions(c.get("db"), query.parent) });
}

export async function getCategoriesController(c: Context<AppEnv>) {
  return c.json({ ok: true, data: await getCategories(c.get("db")) });
}

export async function getCoverageController(
  c: Context<AppEnv>,
  query: { category_id: number; region_code: string },
) {
  return c.json({
    ok: true,
    data: await getCoverage(c.get("db"), query.category_id, query.region_code),
  });
}
