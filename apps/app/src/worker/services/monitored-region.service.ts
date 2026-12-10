import { HTTPException } from "hono/http-exception";
import type { Database } from "../db/index.js";
import {
  MAX_MONITORED_REGIONS,
  clearDefaultMonitoredRegion,
  countMonitoredRegions,
  deleteMonitoredRegion,
  findMonitoredRegion,
  findMonitoredRegions,
  findOldestRemainingRegion,
  findRegionLevelTwo,
  insertMonitoredRegion,
  setMonitoredRegionDefault,
} from "../models/monitored-region.repository.js";

export function listMonitoredRegions(db: Database, userId: number) {
  return findMonitoredRegions(db, userId);
}

export async function addMonitoredRegion(db: Database, userId: number, regionCode: string) {
  const region = await findRegionLevelTwo(db, regionCode);
  if (!region || region.level !== 2) {
    throw new HTTPException(400, { message: "Wilayah harus berupa kabupaten/kota.", cause: "invalid_region" });
  }

  return db.transaction(async (tx) => {
    const existing = await findMonitoredRegion(tx, userId, regionCode);
    if (existing) return { code: region.code, state: "existing" as const };

    const count = await countMonitoredRegions(tx, userId);
    if (count >= MAX_MONITORED_REGIONS) {
      throw new HTTPException(409, { message: "Batas wilayah pantauan sudah mencapai 15.", cause: "monitored_regions_limit" });
    }

    const isDefault = count === 0 ? 1 : 0;
    try {
      await insertMonitoredRegion(tx, userId, regionCode, isDefault);
    } catch (error) {
      const retry = await findMonitoredRegion(tx, userId, regionCode);
      if (retry) return { code: region.code, state: "existing" as const };
      throw error;
    }
    return { code: region.code, state: "created" as const };
  });
}

export async function setDefaultMonitoredRegion(db: Database, userId: number, regionCode: string) {
  return db.transaction(async (tx) => {
    const existing = await findMonitoredRegion(tx, userId, regionCode);
    if (!existing) throw new HTTPException(404, { message: "Wilayah pantauan tidak ditemukan." });
    await clearDefaultMonitoredRegion(tx, userId);
    await setMonitoredRegionDefault(tx, userId, regionCode);
    return { code: regionCode };
  });
}

export async function removeMonitoredRegion(db: Database, userId: number, regionCode: string) {
  return db.transaction(async (tx) => {
    const existing = await findMonitoredRegion(tx, userId, regionCode);
    if (!existing) throw new HTTPException(404, { message: "Wilayah pantauan tidak ditemukan." });
    await deleteMonitoredRegion(tx, userId, regionCode);

    let promoted: string | null = null;
    if (existing.isDefault === 1) {
      const oldest = await findOldestRemainingRegion(tx, userId);
      if (oldest) {
        await setMonitoredRegionDefault(tx, userId, oldest.regionCode);
        promoted = oldest.regionCode;
      }
    }
    return { code: regionCode, promoted_default_code: promoted };
  });
}
