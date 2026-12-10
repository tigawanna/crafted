-- Desktop-only tables: never synced and not part of the Drizzle schema.
-- Runs on every startup, before the Drizzle migrations, so each statement
-- must be safe to repeat (IF NOT EXISTS). Statements are separated by the
-- same breakpoint line drizzle-kit writes between its statements.

-- Which Drizzle migrations (migrations/meta/_journal.json tags) have run.
CREATE TABLE IF NOT EXISTS desktop_migrations (
  tag        TEXT PRIMARY KEY NOT NULL,
  applied_at INTEGER NOT NULL
);
--> statement-breakpoint

-- Embeddings are derived data: each device computes them from its own rows,
-- so they stay out of the synced tables and the event log. dims keeps vectors
-- of different lengths apart; comparing mixed lengths fails the whole query.
CREATE TABLE IF NOT EXISTS store_embeddings (
  collection_id TEXT NOT NULL,
  row_key       TEXT NOT NULL,
  dims          INTEGER NOT NULL,
  embedding     BLOB NOT NULL,
  PRIMARY KEY (collection_id, row_key)
);
