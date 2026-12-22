import { api } from "../../../lib/api.js";

export type MonitoredRegion = {
  code: string;
  name: string;
  kind: string | null;
  level: number;
  parent_code: string | null;
  parent_name: string | null;
  is_default: number;
  created_at: number;
};

type RegionsResponse = { ok: boolean; data: MonitoredRegion[] };

export function fetchMonitoredRegions() {
  return api.get<RegionsResponse>("/api/me/regions");
}

export function addMonitoredRegion(region_code: string) {
  return api.post<{ ok: boolean; data: { code: string; state: string } }>("/api/me/regions", { region_code });
}

export function setDefaultMonitoredRegion(code: string) {
  return api.patch<{ ok: boolean; data: { code: string } }>(`/api/me/regions/${encodeURIComponent(code)}/default`);
}

export function deleteMonitoredRegion(code: string) {
  return api.delete<{ ok: boolean; data: { code: string; promoted_default_code: string | null } }>(`/api/me/regions/${encodeURIComponent(code)}`);
}
