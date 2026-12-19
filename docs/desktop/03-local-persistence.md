# Phase 3 — Go-owned local persistence

Goal: desktop data lives in a SQLite file that Go owns, in the OS app-data
directory, with no change to the event log or sync logic.

## Decision (2026-12-08): dogfood `event-sourced-go`

The owner chose to run desktop sync in Go with
[`event-sourced-go`](../../../npm/locally-first/packages/event-sourced-go)
(`locally-first` repo, branch `feat/event-sourced-go`) instead of the driver
swap below, so the engine matures into a reusable package. What was built is
in [backlog](backlog.md#phase-3-go-owned-sqlite-with-event-sourced-go) and the
data flow in [`apps/desktop/internal/store/README.md`](../../apps/desktop/internal/store/README.md).

- Database: [`github.com/liustack/sqlite`](https://github.com/liustack/sqlite)
  (pure Go, no cgo), opened with `sqlite.Open(path, vec.Option())` —
  decision D5a below, which replaces D5.
- ~~D5 (2026-12-08): `turso.tech/database/tursogo`, driver `"turso"`, chosen
  over `modernc.org/sqlite` for its vector functions.~~ Superseded by D5a.
- File: `$XDG_DATA_HOME/CraVfted/local.db`.

### Decision D5a (2026-12-15): liustack instead of Turso

The owner swapped the driver and nothing else. `pocketbase/dbx`, the
Drizzle-generated schema and the migration runner (`store/tables/migrate.go`)
stay.

- **Why:** liustack has the vector functions Turso was chosen for (`ext/vec`:
  `vec_f32`, `vec_distance_cosine`), background jobs on the same database
  (`queue`, for the embeddings re-index in
  [04-03](04-03-embeddings-and-search.md)), and a much smaller binary. The
  Linux release build (`go build -tags production,gtk3 -trimpath -ldflags "-s -w"`)
  went from 41.0 MB on Turso to 26.9 MB.
- **Same file, same vectors:** a `local.db` Turso wrote opens unchanged
  (`integrity_check` ok), and a vector `vector32` wrote reads back
  byte-identical through `vec_f32`, with the same cosine distance.
- **Opened directly, not through `es.OpenSQLPool`:** that helper finds a
  driver by name, and `vec.Option()` only reaches a connector built by
  `sqlite.Open` / `sqlite.NewConnector`. liustack's defaults (WAL,
  `BEGIN IMMEDIATE`, 5 s `busy_timeout`) cover what the old PRAGMA list set;
  `foreign_keys` is turned off in the DSN (`_pragma=foreign_keys(0)`).
- **No sqlc, no goose.** `task generate:schema` already generates the row
  structs dbx scans into; sqlc would need annotations in the Drizzle `.sql`
  files. goose would need `-- +goose Up` lines in generated files or glue per
  Drizzle file, a copy of the `desktop_migrations` rows into its own table on
  first start, and about 1.5 MB, for no behaviour the runner lacks. Revisit
  only if migrations stop coming from Drizzle.

## Decision (2026-12-10): typed tables from the Drizzle schema

Collections live in real SQL tables, not one JSON document per row. The
owner found the JSON tables hard to read and the inline `CREATE TABLE`
strings hard to maintain.

- **Schema source:** `packages/db/src/sqlite/desktop.ts` re-exports the 24
  synced tables from the Drizzle SQLite schema, keyed by collection id.
  `drizzle.desktop.config.ts` writes migrations straight into
  `apps/desktop/internal/store/tables/migrations/`. `scripts/desktop-schema/manifest.ts`
  writes `manifest.json` (payload field → column → kind). Regenerate both with
  `task generate:schema` in `apps/desktop` (= `pnpm --filter @repo/db
  db:generate:desktop`).
- **Startup:** Go embeds the SQL and runs `tables/local.sql` (desktop-only
  tables: the migration ledger, `store_embedding_chunks`), then every Drizzle
  migration the ledger hasn't recorded. No DDL lives in Go strings.
- **Fallback:** a collection with no Drizzle table (only `settings`) keeps a
  JSON table. A pulled event that won't fit its table (unknown field, failed
  constraint) is dead-lettered by the engine, as before.
- **Foreign keys off.** The Drizzle tables reference `user` (absent on
  desktop) and cascade parent deletes. Enforcing them would reject rows pulled
  before their parent and delete children without events. The event log is
  the integrity authority.
- **Embeddings** stay in `store_embedding_chunks` (derived, never synced). The
  manifest lists `embedding` as derived: accepted in payloads, never written.
  The per-table `embedding` column is unused for now.
- **Old files:** a `local.db` from the JSON layout is refused with
  `ErrLegacyLayout` (the typed tables share its names). Delete the
  `local.db*` files; sync pulls the data back. 1,561 rows from the owner's
  JSON-layout file replayed into the typed tables with every field
  round-tripping.
- **Engine fix** (`event-sourced-go`, unpublished): `ResetLocalReplica` and the
  authoritative pull selected keys by `KeyColumn()` from a table named after
  the collection. That fails for any store whose SQL differs, including
  `JSONTable` (SQLite read `"id"` as a string literal, so rows survived the
  reset). A store can now implement `es.KeyLister`; `JSONTable` and
  `tables.Table` do.
- **Guard:** `table-manifest.test.ts` (desktop frontend) fails when an app
  collection or row field has no desktop column.

## Remaining work (start here)

Phase 3 is done in code. These gaps are left, in order. They can wait if
phase 4 is the better use of a session; none of them blocks phase 4 code.

0. **Generic access vs concrete queries** (done 2026-12-10).
   - **Generic accessor stays.** `Service.Query` / `Count` / `Get` take a
     collection name and build SQL at run time, returning `es.Payload`. Keep
     them for collection-agnostic code: sync and the frontend's
     collection-level data access.
   - **Concrete queries are written concretely.** A feature-specific read (a
     join, an aggregate, a report) is a named Go function that builds the
     query with [`pocketbase/dbx`](https://github.com/pocketbase/dbx)
     (`s.builder(ctx)`, `store/concrete.go`) and scans into the generated row
     structs. Reads only: writes stay events through `Apply`.
   - **Struct generation:** `task generate:schema` now also writes
     `store/models/models_gen.go` (`packages/db/scripts/desktop-schema/go-structs.ts`):
     one struct per table with `db` / `json` tags, nullable columns as
     pointers, JSON columns as `models.JSONText`, and `<Name>Cols` column
     names so a dropped column breaks the build.
   - **Verified:** `store/concrete_test.go` runs dbx's SQLite dialect on
     liustack (nullable, boolean, JSON, `GROUP BY`).
   - **Zod stays on the TypeScript side.** The Go structs are for Go only;
     no Zod is generated from Go (`Hypersequent/zen` dropped). The frontend
     row contracts in `@repo/isomorphic` stay hand-written (enums, the layout
     shape, defaults older rows need, no drizzle-orm in frontend bundles) and
     `packages/db/src/sqlite/contracts/app-row-contracts.ts` ties them to the
     desktop Drizzle tables at compile time: `pnpm --filter @repo/db
     check-types` fails on a missing or extra field, a type the column can't
     store, or a nullable column the contract won't accept.

1. **Exit gate in the real app** (owner; `pnpm desktop:dev`). First real-app
   run on the typed tables. Delete `~/.local/share/CraVfted/local.db*` first
   (old JSON layout); the first sync pulls everything back.
   - [ ] Create, edit, reorder and delete résumé rows; quit, relaunch; data stays.
   - [ ] Same with the network off.
   - [ ] Quit while a sync is running: the app exits promptly (the shutdown
     ```
     deadlock fixed on 2026-12-09 hung exactly here).
     ```
   - [ ] Delete `~/.local/share/CraVfted/local.db*`: clean empty app.
   - [x] Desktop → server: the owner's test syncs arrived correctly (2026-12-09).
   - [ ] Server → desktop: an edit on web appears on desktop after a pull.
2. **Cross-platform build check.** liustack is pure Go but builds only for
   amd64 and arm64 on Linux, macOS and Windows. Only Linux has been built and
   run; build and launch macOS and Windows.

3. **Clock-aligned sync** (done 2026-12-12): `Align` in `event-sourced-go`,
   `align` in `event-sourced-collection`; see the next section.
4. **Publish the packages:**
   - `event-sourced-go`: **published** as `packages/event-sourced-go/v0.1.0`; v0.1.1 (2026-12-15) swaps its second test driver from Turso to liustack
     (2026-12-12, commit `45dbbc6` on `locally-first` `main`). Desktop's
     `go.mod` requires it directly; the local `replace` is gone, so CI and
     other machines build desktop.
   - `event-sourced-collection`: **published** as 0.0.17 (2026-12-12);
     catalog bumped. Web runs `db.startAutoSync({ align })` from
     `apps/web/src/data-access-layer/event-sourced/sync/background-sync.ts`.
     Its after-sync work (rebuild wipe, compaction, squash, prune) and the
     transfer progress moved to the engine's `onSyncComplete` hook and
     `isSyncing` status (`sync/after-sync.ts`, `sync/lifecycle.ts`), so slot
     runs and "Sync now" get the same treatment. `kickManagedSync` is gone.

Not blocking: desktop compaction proposals (wait until web's
`compactOnClient` stops being a stub); Wails IPC cost of the startup load
(only measurable inside the app).

## Clock-aligned sync (package work)

**Why:** Nest runs on a serverless platform billed while an instance is
awake. Devices that sync whenever they like keep waking it for single
requests. If every device syncs in the same short windows, an instance wakes,
serves the burst, and sleeps until the next window.

**Goal:** an optional schedule that syncs on fixed UTC wall-clock slots:
every 15 minutes at :00, :15, :30, :45 (12:00, 12:15, 12:30, 12:45, 13:00…).

**Status (2026-12-12):** built and tested in both packages. Desktop uses it
(`Align: 15 * time.Minute`, `AlignJitter: 30 * time.Second` in
`apps/desktop/internal/store/autosync.go`), and so does web (0.0.17,
`sync/background-sync.ts`). Decisions
taken from the proposals below: 0–30 s jitter, app start and sign-in sync at
once, 15 minutes on both clients. Beyond the plan: a slot inside a server
batch hold is skipped (the hold's own timer runs), and the slot clock
re-checks the wall clock every minute so a suspended laptop or throttled tab
catches up. In Go, local edits never triggered a run (only the TypeScript
controller watches the outbox), so there `Align` just replaces `Interval`.

**How it worked before:**

| Client  | When it syncs                                                                                                                                                            |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Web     | Once on dashboard mount (`kickManagedSync` in `apps/web/src/data-access-layer/event-sourced/app-settings.ts`), on enabling sync, and "Sync now". No timer, no auto-sync. |
| Desktop | `event-sourced-go` `StartAutoSync`: at start, on 15-minute UTC slots (was every 2 minutes), failed runs retry at the next slot, and "Sync now" / sign-in.                |

Both packages have an auto-sync controller with a plain repeating interval:
`AutoSyncOptions.intervalMs` / `debounceMs` / `retryDelayMs` in
`event-sourced-collection` (`src/core/auto-sync.ts`) and
`AutoSyncOptions.Interval` / `Debounce` / `RetryDelay` in `event-sourced-go`
(`autosync.go`).

**Plan (same design in both packages):**

1. New option, off by default so current users see no change. Sketch:
   - TS: `align?: { everyMs: number; offsetMs?: number; jitterMs?: number }`
   - Go: `Align time.Duration`, `AlignOffset time.Duration`, `AlignJitter time.Duration`

     Next run = the next multiple of `everyMs` since the Unix epoch, plus
     offset, plus a random 0..jitter. Epoch multiples are UTC slots, so every
     device lands on the same :00/:15/:30/:45 with no time-zone handling.
2. With `align` set, every automatic trigger waits for the next slot:
   - local edits (today: 250 ms debounce) → next slot;
   - error retries (today: 5 s) → next slot;
   - the server's `batchHold` delay is still honored: run at the later of the
     two.
   - Explicit "Sync now" (`syncNow` / `SyncNow`) stays immediate.
3. Recompute the next slot from the wall clock after every run and on wake.

   A fixed `setInterval` / `time.Ticker` drifts and misses slots after laptop
   sleep.

4. Testable time: inject a clock (`now()` and a timer factory) so tests can

   jump to 12:14:59 and assert one run at 12:15:00.

5. Tests in both packages: next-slot math (exact slot boundary, offset,

   jitter range), edits batching into one run, retry snapping, `syncNow`
   bypass, `batchHold` interaction.

6. Adopt it:
   - Desktop: `startAutoSync` in `apps/desktop/internal/store/autosync.go` passes
     `Align: 15 * time.Minute` instead of the 2-minute interval.
   - Web: move from the one-shot `kickManagedSync` to the package's
     `startAutoSync` with the same `align`, keeping the mount and enable
     kicks.

**Decisions for the owner:**

- Default jitter. All devices hitting second 0 exactly is the point, but a
  few seconds of spread (e.g. `jitterMs: 30_000`) avoids a thundering herd.
  Proposed: 0–30 s.
- Should a sign-in or app start sync at once (as now) or wait for the next
  slot? Proposed: at once; it's a one-off, not a straggler loop.
- Is 15 minutes right for both web and desktop, or a server-side setting
  clients read?

## Fallback design (not built)

Everything from here down is the driver-swap design kept in case the Go engine
is abandoned. It does not describe the code.

### Swap the driver, not the data layer

The web stack is three layers:

```text
event-sourced-collection   (outbox, events, sync)          ← keep
TanStack DB persistence    (@tanstack/db-sqlite-persistence-core)  ← keep
SQLiteDriver               (wa-sqlite in OPFS)              ← replace
```

`SQLiteDriver` is four functions: `exec(sql)`, `query(sql, params)`,
`run(sql, params)`, `transaction(fn)`. Desktop implements it by calling a Go
Wails service that runs the SQL against a real file. Everything above it —
collections, outbox, `sync_event` push/pull, squash rules — is the same code
the web runs, so behaviour can't drift.

Rejected for now: reimplementing the event log in Go. It doubles the domain
logic (event shapes, outbox, replay) in a second language. Revisit only if the
binding round trip proves too slow after batching.

### Go side (`apps/desktop/internal/store/`)

- File: `xdg.DataHome/CraVfted/cravfted.sqlite` via `github.com/adrg/xdg`
  (already an indirect dependency). One file per signed-in Firebase UID, plus
  one for signed-out use, so accounts never mix.
- Pragmas: `journal_mode=WAL`, `foreign_keys=ON`, `busy_timeout=5000`.
- Bound service `StoreService`:
  - `Exec(sql string) error`
  - `Query(sql string, params []any) ([]map[string]any, error)`
  - `Run(sql string, params []any) error`
  - `Begin() (txID string, error)`, `Commit(txID)`, `Rollback(txID)` — the JS
    driver's `transaction(fn)` maps to these; Go pins a `*sql.Conn` per tx.
  - `Batch(stmts []Stmt) ([]Result, error)` — one round trip for hydrate.
- Statement allowlist is not practical (TanStack generates SQL), so the
  service only binds to the app's own WebView. Do not expose it over HTTP.
- Errors: map `SQLITE_BUSY`, `SQLITE_CORRUPT`, `SQLITE_FULL` to typed error
  codes the JS side can act on.

### JS side (`apps/desktop/frontend/src/data/`)

- `go-sqlite-driver.ts`: implements `SQLiteDriver` over the generated bindings.
- Build the DB with the `event-sourced-collection` entry that accepts a custom
  persistence (check whether `.` or `./node` takes a driver; if neither, add an
  option upstream — the package is ours).
- Reuse the web collection definitions. Move `AppCollectionDefs` and schemas
  out of `apps/web/src/data-access-layer/event-sourced/` into a shared package
  so desktop does not import web.
- Sync transport: same push/pull as web with the bearer from the desktop
  `AuthService` (phase 1). Rename `createCookieSyncTransport` — it has not used
  cookies since the Firebase move.

### ~~Interim: OPFS in the WebView~~ (Dont do this, lets put all o our effort in making the GO owned db piece work)

Until the driver lands, desktop may run the browser stack unchanged. Before
relying on it, check that OPFS + wa-sqlite works in WebKitGTK (Linux), WKWebView
(macOS), and WebView2 (Windows). Data written there will **not** migrate
automatically; treat it as disposable dev data.

### Migration and recovery

- Schema: TanStack persistence creates its own tables. App-level migrations
  (if any) run in Go at open, tracked with `PRAGMA user_version`.
- Moving from OPFS or another device: turn on Managed sync and pull (decision
  D6). No file-level import in v1.
- Backup: `StoreService.Export(path)` uses `VACUUM INTO`; expose as
  "Export local data" in Settings.
- Corruption: on `SQLITE_CORRUPT` at open, rename the file to
  `*.corrupt-<timestamp>`, start empty, offer re-pull from sync. Mirrors
  `event-sourced/recovery/local-reset.ts` on web.

### Risks to measure first

- Hydrate time on a seeded 16k-event DB through bindings vs. OPFS in Chrome.
  Target: within 2× of web. If not, add `Batch` use or move hydrate queries
  into one Go call.
- Wails binding payload size for large `query` results.

## Exit gate

Tracked as checkboxes under [Remaining work](#remaining-work-start-here).

- Network off: create, edit, reorder, and delete résumé rows; restart; data
  is there.
- File lives under the app-data dir; deleting it resets the app cleanly.
- Managed sync on: an edit on desktop appears on web after pull, and back.
- Tests: Go unit tests for `StoreService` (tx, errors); a driver contract test
  that runs the same suite against wa-sqlite and the Go driver.
