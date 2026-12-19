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
-- so they stay out of the synced tables and the event log. A long row is
-- split into chunks (one vector each, chunk 0 first) so its end is not cut
-- off at the model's 512-token window; search ranks a row by its closest
-- chunk. dims keeps vectors of different lengths apart; comparing mixed
-- lengths fails the whole query.
CREATE TABLE IF NOT EXISTS store_embedding_chunks (
  collection_id TEXT NOT NULL,
  row_key       TEXT NOT NULL,
  chunk         INTEGER NOT NULL,
  dims          INTEGER NOT NULL,
  embedding     BLOB NOT NULL,
  PRIMARY KEY (collection_id, row_key, chunk)
);
--> statement-breakpoint

-- store_embeddings held one vector per row, before chunking. local.sql can
-- only add tables, so chunks got a new one; the old vectors are derived data
-- made under an older model key, which re-embeds every row anyway. Safe to
-- repeat.
DROP TABLE IF EXISTS store_embeddings;
--> statement-breakpoint

-- What each stored embedding was made from, so the indexer re-embeds a row
-- only when its text (content_hash) or the model changed. Kept apart from
-- the vectors because local.sql can only add tables, not columns, to a
-- file that already exists.
CREATE TABLE IF NOT EXISTS store_embedding_state (
  collection_id TEXT NOT NULL,
  row_key       TEXT NOT NULL,
  model         TEXT NOT NULL,
  content_hash  TEXT NOT NULL,
  embedded_at   INTEGER NOT NULL,
  PRIMARY KEY (collection_id, row_key)
);
--> statement-breakpoint

-- desktop_sync_target never shipped (it lacked forward_auth); a dev database
-- may still have it. Safe to repeat, and removable once no dev copy remains.
DROP TABLE IF EXISTS desktop_sync_target;
--> statement-breakpoint

-- The sync server this device uses when it is not the Cravfted one. One row at
-- most; no row means the official server. forward_auth = 1 sends the Cravfted
-- sign-in (Firebase ID token) to it instead of a pasted token. The pasted
-- token is not here: it is a secret, so it lives in the OS keychain.
CREATE TABLE IF NOT EXISTS desktop_sync_server (
  id           INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
  url          TEXT NOT NULL,
  forward_auth INTEGER NOT NULL DEFAULT 0
);
