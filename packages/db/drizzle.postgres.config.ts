import { defineConfig } from "drizzle-kit";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

function postgresUrl() {
  if (process.env.POSTGRES_URL) return process.env.POSTGRES_URL;
  // apps/nest/.env still counts until Nest is removed.
  const envFile = ["apps/go-api/.env", "apps/nest/.env"]
    .map((path) => resolve(__dirname, "../..", path))
    .find((path) => existsSync(path));
  if (!envFile) throw new Error("POSTGRES_URL is required for the Postgres migration track");
  const text = readFileSync(envFile, "utf8");
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("POSTGRES_URL=")) continue;
    const value = trimmed
      .slice("POSTGRES_URL=".length)
      .trim()
      .replace(/^["']|["']$/g, "");
    if (value) return value;
  }
  throw new Error("POSTGRES_URL is required for the Postgres migration track");
}

const url = postgresUrl();

export default defineConfig({
  schema: "./src/postgres/schema/**/*.ts",
  out: "./src/postgres/migrations",
  dialect: "postgresql",
  dbCredentials: { url },
  strict: true,
  verbose: true,
});
