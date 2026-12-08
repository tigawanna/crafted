# Phase 3 — Go-owned local persistence

Goal: desktop data lives in a SQLite file that Go owns, in the OS app-data
directory, with no change to the event log or sync logic.

## Decision (2026-12-08): dogfood `event-sourced-go`

The owner chose to run desktop sync in Go with
[`event-sourced-go`](../../../npm/locally-first/packages/event-sourced-go)
(`locally-first` repo, branch `feat/event-sourced-go`) instead of the driver
swap below, so the engine matures into a reusable package. Status and the
bridge plan are in [backlog](backlog.md#phase-3-go-owned-sqlite-with-event-sourced-go).
The driver-swap design is kept below as the fallback.

## Fallback approach: swap the driver, not the data layer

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

## Go side (`apps/desktop/store/`)

- Library: `modernc.org/sqlite` (pure Go, no cgo, cross-compiles) — decision
  D5. Alternative `ncruces/go-sqlite3` (wasm, also cgo-free).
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

## JS side (`apps/desktop/frontend/src/data/`)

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

## Interim: OPFS in the WebView

Until the driver lands, desktop may run the browser stack unchanged. Before
relying on it, check that OPFS + wa-sqlite works in WebKitGTK (Linux), WKWebView
(macOS), and WebView2 (Windows). Data written there will **not** migrate
automatically; treat it as disposable dev data.

## Migration and recovery

- Schema: TanStack persistence creates its own tables. App-level migrations
  (if any) run in Go at open, tracked with `PRAGMA user_version`.
- Moving from OPFS or another device: turn on Managed sync and pull (decision
  D6). No file-level import in v1.
- Backup: `StoreService.Export(path)` uses `VACUUM INTO`; expose as
  "Export local data" in Settings.
- Corruption: on `SQLITE_CORRUPT` at open, rename the file to
  `*.corrupt-<timestamp>`, start empty, offer re-pull from sync. Mirrors
  `event-sourced/recovery/local-reset.ts` on web.

## Risks to measure first

- Hydrate time on a seeded 16k-event DB through bindings vs. OPFS in Chrome.
  Target: within 2× of web. If not, add `Batch` use or move hydrate queries
  into one Go call.
- Wails binding payload size for large `query` results.

## Exit gate

- Network off: create, edit, reorder, and delete résumé rows; restart; data
  is there.
- File lives under the app-data dir; deleting it resets the app cleanly.
- Managed sync on: an edit on desktop appears on web after pull, and back.
- Tests: Go unit tests for `StoreService` (tx, errors); a driver contract test
  that runs the same suite against wa-sqlite and the Go driver.
