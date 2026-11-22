import type { Database } from "../db/index.js";
import { findRunnerStatusRows } from "../models/runner.repository.js";
import { findSettingValue } from "../models/setting.repository.js";
import { ADMIN_SETTING_DEFINITIONS } from "../util/setting-config.js";

const OFFLINE_AFTER_KEY = "runner.offline_after_seconds";
const offlineAfterDefinition =
  ADMIN_SETTING_DEFINITIONS[OFFLINE_AFTER_KEY];

export async function getRunnerStatus(
  db: Database,
  now = Math.floor(Date.now() / 1000),
) {
  const [runnerRows, setting] = await Promise.all([
    findRunnerStatusRows(db),
    findSettingValue(db, OFFLINE_AFTER_KEY),
  ]);
  const offlineAfterSeconds = setting
    ? parseOfflineAfterSeconds(setting.value)
    : offlineAfterDefinition.default;

  return {
    server_time: now,
    offline_after_seconds: offlineAfterSeconds,
    runners: runnerRows.map(({ id, version, lastSeenAt }) => ({
      id,
      version,
      status:
        lastSeenAt !== null && now - lastSeenAt <= offlineAfterSeconds
          ? ("online" as const)
          : ("offline" as const),
      last_seen_at: lastSeenAt,
    })),
  };
}

function parseOfflineAfterSeconds(value: string): number {
  const parsed = Number(value);
  if (
    !Number.isSafeInteger(parsed) ||
    parsed < offlineAfterDefinition.min ||
    parsed > offlineAfterDefinition.max
  ) {
    throw new Error(
      `Setting ${OFFLINE_AFTER_KEY} harus berupa bilangan bulat antara ${offlineAfterDefinition.min} dan ${offlineAfterDefinition.max}.`,
    );
  }
  return parsed;
}
