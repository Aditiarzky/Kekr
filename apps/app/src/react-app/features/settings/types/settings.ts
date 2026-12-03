import { adminSettingsBody } from "../../../../worker/services/admin.service";
import { AdminSettingKey } from "../../../../worker/util/setting-config";

export type AdminSettingsPayload = adminSettingsBody;

export type AdminSettingItem = {
  key: AdminSettingKey;
  value: number | string;
  updatedAt?: number;
};

export type AdminSettingsListResponse = {
  ok: boolean;
  data: AdminSettingItem[];
};
