import type { Context } from "hono";
import {
  getCategories,
  getCoverage,
  getRegions,
} from "../services/catalog.service.js";
import { createUserCategory } from "../services/category.service.js";
import type { AppEnv } from "../types.js";

export async function getRegionsController(
  c: Context<AppEnv>,
  query: { parent?: string; q?: string; level?: string },
) {
  const level =
    query.level === undefined
      ? undefined
      : Number.parseInt(query.level, 10);
  if (
    query.level !== undefined &&
    query.level !== "" &&
    (level === undefined || Number.isNaN(level) || level < 1 || level > 3)
  ) {
    return c.json({ ok: false, error: "Parameter level wilayah tidak valid." }, 400);
  }

  const regions = await getRegions(c.get("db"), {
    parentCode: query.parent,
    q: query.q,
    level,
  });
  return c.json({ ok: true, data: regions });
}

export async function getCategoriesController(
  c: Context<AppEnv>,
  query: { q?: string },
) {
  const categories = await getCategories(c.get("db"), query.q);
  return c.json({ ok: true, data: categories });
}

export async function postCategoryController(
  c: Context<AppEnv>,
  input: { name: string },
) {
  const category = await createUserCategory(
    c.get("db"),
    c.env.OPENAI_API_KEY,
    input,
  );
  return c.json({ ok: true, data: category }, 201);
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
