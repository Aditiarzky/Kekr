import { api } from "../../../lib/api";
import {
  AdminSettingsListResponse,
  AdminSettingsPayload,
} from "../types/settings";

// 3. GET Admin Settings
type AdminSettingsApiResponse = {
  ok: boolean;
  data: Array<{
    key: AdminSettingsListResponse["data"][number]["key"];
    value: number | string;
    description?: string;
    updated_at?: number | null;
  }>;
};

export function fetchAdminSettings() {
  return api
    .get<AdminSettingsApiResponse>("/api/admin/settings")
    .then((response) => ({
      ok: response.ok,
      data: response.data.map(({ updated_at, ...setting }) => ({
        ...setting,
        updatedAt: updated_at,
      })),
    }));
}

// 4. PUT Update Admin Settings
export function updateAdminSettings(payload: AdminSettingsPayload) {
  return api.put<AdminSettingsPayload>("/api/admin/settings", payload);
}
