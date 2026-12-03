import { api } from "../../../lib/api";
import {
  AdminSettingsListResponse,
  AdminSettingsPayload,
} from "../../users/types/settings";

// 3. GET Admin Settings
export function fetchAdminSettings() {
  return api.get<AdminSettingsListResponse>("/api/admin/settings");
}

// 4. PUT Update Admin Settings
export function updateAdminSettings(payload: AdminSettingsPayload) {
  return api.put<AdminSettingsPayload>("/api/admin/settings", payload);
}
