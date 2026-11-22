import { sql } from "drizzle-orm";
import { createDatabase } from "../db/index.js";
import type { Bindings } from "../types.js";

export async function checkDatabaseConnection(
  bindings: Bindings,
): Promise<void> {
  const db = createDatabase(
    bindings.TURSO_DATABASE_URL,
    bindings.TURSO_AUTH_TOKEN,
  );
  await db.get(sql`SELECT 1`);
}

export function isSupportedDatabaseUrl(value: string): boolean {
  try {
    return ["libsql:", "https:", "http:", "wss:", "ws:", "file:"].includes(
      new URL(value).protocol,
    );
  } catch {
    return false;
  }
}
