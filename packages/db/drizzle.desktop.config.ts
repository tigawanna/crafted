import { defineConfig } from "drizzle-kit";

/**
 * Migrations for the desktop app's local database: only the synced collection
 * tables (`src/sqlite/desktop.ts`), written straight into the Go store, which
 * embeds and runs them at startup. No database connection is needed to generate.
 */
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/sqlite/desktop.ts",
  out: "../../apps/desktop/internal/store/tables/migrations",
});
