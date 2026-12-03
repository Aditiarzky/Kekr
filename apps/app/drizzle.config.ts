import { config as loadEnv } from "dotenv";
import { defineConfig } from "drizzle-kit";

loadEnv({ path: ".env" });

export default defineConfig({
  dialect: "turso",
  schema: "./src/worker/db/schema.ts",
  out: "../../migrations/generated",
  dbCredentials: {
    url: process.env.TURSO_DATABASE_URL ?? "file:local.db",
    authToken: process.env.TURSO_AUTH_TOKEN,
  },
  tablesFilter: ["!__turso_internal_*"],
});
