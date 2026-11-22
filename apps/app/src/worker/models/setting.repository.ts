import { eq, sql } from "drizzle-orm";
import { Database } from "../db";
import { settings } from "../db/schema";
import { adminSettingsBody } from "../services/admin.service";
import {
  ADMIN_SETTING_DEFINITIONS,
  AdminSettingKey,
} from "../util/setting-config";

export function getAdminSettingsRepo(db: Database) {
  return db.select().from(settings).all();
}

export function findSettingValue(db: Database, key: string) {
  return db.select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, key))
    .get();
}

export function updateAdminSettingsRepo(
  db: Database,
  settingsToUpdate: { key: AdminSettingKey; value: string }[],
) {
  const now = Date.now();

  return db
    .insert(settings)
    .values(
      settingsToUpdate.map(({ key, value }) => ({
        key,
        value: value,
        description: ADMIN_SETTING_DEFINITIONS[key].description,
        updatedAt: now,
      })),
    )
    .onConflictDoUpdate({
      target: settings.key,
      set: {
        value: sql`excluded.value`,
        updatedAt: now,
      },
    })
    .returning();
}
