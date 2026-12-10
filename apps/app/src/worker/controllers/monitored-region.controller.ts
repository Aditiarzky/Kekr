import type { Context } from "hono";
import type { AppEnv } from "../types.js";
import {
  addMonitoredRegion,
  listMonitoredRegions,
  removeMonitoredRegion,
  setDefaultMonitoredRegion,
} from "../services/monitored-region.service.js";

export async function getMonitoredRegionsController(c: Context<AppEnv>) {
  return c.json({ ok: true, data: await listMonitoredRegions(c.get("db"), c.get("authUser").id) });
}

export async function postMonitoredRegionController(c: Context<AppEnv>, body: { region_code: string }) {
  const result = await addMonitoredRegion(c.get("db"), c.get("authUser").id, body.region_code);
  return c.json({ ok: true, data: result }, result.state === "created" ? 201 : 200);
}

export async function patchDefaultMonitoredRegionController(c: Context<AppEnv>, regionCode: string) {
  return c.json({ ok: true, data: await setDefaultMonitoredRegion(c.get("db"), c.get("authUser").id, regionCode) });
}

export async function deleteMonitoredRegionController(c: Context<AppEnv>, regionCode: string) {
  return c.json({ ok: true, data: await removeMonitoredRegion(c.get("db"), c.get("authUser").id, regionCode) });
}
