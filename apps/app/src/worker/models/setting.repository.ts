import { Database } from "../db";
import { settings } from "../db/schema";

export function getAdminSettingsRepo(db: Database) {
  return db.select().from(settings).all();
}
