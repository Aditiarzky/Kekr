import { HTTPException } from "hono/http-exception";
import type { Database } from "../db/index.js";
import {
  findActiveCategoryById,
  findCoverageRows,
  findRegionByCode,
  findRegionsByLevel,
  findRegionsByParent,
  findSettingValues,
  searchActiveCategories,
  searchRegionsByName,
  searchRegionsByParentAndName,
} from "../models/catalog.repository.js";
import { ADMIN_SETTING_DEFINITIONS } from "../util/setting-config.js";

const FRESHNESS_SETTING_KEYS = [
  "stale_days.default",
  "stale_days.fast",
  "stale_days.stable",
] as const;

type FreshnessGroup = "default" | "fast" | "stable";

export async function getRegions(
  db: Database,
  options: { parentCode?: string; q?: string; level?: number } = {},
) {
  const { parentCode, q, level } = options;
  const normalizedQ = q?.trim().toLowerCase();

  if (parentCode) {
    const parent = await findRegionByCode(db, parentCode);
    if (!parent) {
      throw new HTTPException(404, {
        message: "Wilayah induk tidak ditemukan.",
      });
    }
    if (parent.level !== 1 && parent.level !== 2) {
      throw new HTTPException(400, {
        message: "Wilayah induk harus berupa provinsi atau kabupaten/kota.",
      });
    }

    const children = normalizedQ
      ? await searchRegionsByParentAndName(db, parent.code, normalizedQ)
      : await findRegionsByParent(db, parent.code);
    return children.filter((region) => region.level === parent.level + 1);
  }

  if (normalizedQ) {
    if (level !== 1 && level !== 2 && level !== 3) {
      throw new HTTPException(400, {
        message:
          "Pencarian wilayah tanpa parent harus menyertakan level 1, 2, atau 3.",
      });
    }
    return searchRegionsByName(db, normalizedQ, level);
  }

  if (level === 2 || level === 3) {
    return findRegionsByLevel(db, level);
  }

  return findRegionsByLevel(db, 1);
}

export function getCategories(db: Database, q?: string) {
  const normalizedQ = q?.trim().toLowerCase();
  return searchActiveCategories(db, normalizedQ);
}

export async function getCoverage(
  db: Database,
  categoryId: number,
  regionCode: string,
  now = Math.floor(Date.now() / 1000),
) {
  const [category, region] = await Promise.all([
    findActiveCategoryById(db, categoryId),
    findRegionByCode(db, regionCode),
  ]);

  if (!category) {
    throw new HTTPException(404, {
      message: "Kategori aktif tidak ditemukan.",
    });
  }
  if (!region) {
    throw new HTTPException(404, { message: "Wilayah tidak ditemukan." });
  }
  if (region.level !== 2 && region.level !== 3) {
    throw new HTTPException(400, {
      message:
        "Status coverage hanya tersedia untuk kabupaten/kota atau kecamatan.",
    });
  }

  const childRegions =
    region.level === 2 ? await findRegionsByParent(db, region.code) : [region];
  const districtRegions = childRegions.filter((child) => child.level === 3);
  const rows = await findCoverageRows(
    db,
    categoryId,
    districtRegions.map(({ code }) => code),
  );

  const settingRows = await findSettingValues(db, [...FRESHNESS_SETTING_KEYS]);
  const settingMap = new Map(settingRows.map(({ key, value }) => [key, value]));
  const items = districtRegions.map((district) => {
    const row = rows.find(
      (candidate) => candidate.regionCode === district.code,
    );
    return {
      region_code: district.code,
      region_name: district.name,
      status: getCoverageStatus(row, category.freshnessGroup, settingMap, now),
      last_fetched_at: row?.lastFetchedAt ?? null,
      result_count: row?.resultCount ?? null,
    };
  });

  return {
    category_id: category.id,
    region_code: region.code,
    region_level: region.level,
    items,
  };
}

function getCoverageStatus(
  row: Awaited<ReturnType<typeof findCoverageRows>>[number] | undefined,
  freshnessGroup: string,
  settingMap: Map<string, string>,
  now: number,
): "none" | "fresh" | "stale" | "queued" | "running" | "failed" {
  if (!row) return "none";
  if (row.jobStatus === "running" || row.status === "running") return "running";
  if (row.jobStatus === "queued" || row.status === "queued") return "queued";
  if (row.status === "failed") return "failed";

  const settingKey = freshnessSettingKey(freshnessGroup);
  const fallback = ADMIN_SETTING_DEFINITIONS[settingKey].default;
  const configured = settingMap.get(settingKey);
  const staleDays = configured === undefined ? fallback : Number(configured);
  if (
    !Number.isSafeInteger(staleDays) ||
    staleDays < ADMIN_SETTING_DEFINITIONS[settingKey].min ||
    staleDays > ADMIN_SETTING_DEFINITIONS[settingKey].max
  ) {
    throw new Error(`Setting ${settingKey} memiliki nilai yang tidak valid.`);
  }

  if (row.status === "done" && row.lastFetchedAt !== null) {
    return now - row.lastFetchedAt < staleDays * 86_400 ? "fresh" : "stale";
  }
  return "stale";
}

function freshnessSettingKey(group: string) {
  const normalized: FreshnessGroup =
    group === "fast" || group === "stable" ? group : "default";
  return `stale_days.${normalized}` as (typeof FRESHNESS_SETTING_KEYS)[number];
}
