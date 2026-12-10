# Desktop backlog

Record of finished work on the desktop plan (branch `feat/desktop`). Open work
lives in the phase docs, so a session starts from the phase it is working on.

## ▶ Start here next session (updated 2026-12-09)

Pick one track; both are ready.

| Track                      | First step                                                                                       | Where                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| Close phase 3's gaps       | Real-app exit gate on Turso; then pull from remote (push already verified by the owner)          | [03 → Remaining work](03-local-persistence.md#remaining-work-start-here)           |
| Clock-aligned sync         | Add `align` to `event-sourced-collection` and `event-sourced-go` auto-sync, then publish         | [03 → Clock-aligned sync](03-local-persistence.md#clock-aligned-sync-package-work) |
| Start phase 4 (desktop AI) | Spike `tanstack-ai-go`: does its stream drive the web chat client? OpenAI-only today, no release | [04 → Spike](04-local-ai.md#1-spike-tanstack-ai-go)                                |

Embeddings: groundwork only in phase 4 (an `Embedder` interface, model id per
vector, indexer). The dashboard search bar comes later.

Owner decisions waiting: D9–D11 in [README](README.md#decisions-needed-from-the-owner)
(Go AI library, embedding model, sync jitter and slot length).

## Done (committed)

- [x] **Shared database** — `@repo/app-db`: collection configs,
      `AppDbProvider` / `useAppDb`, in-memory database with a sample seed for
      desktop and Storybook.
- [x] **Dashboard home and all 13 library pages, including jobs** — one set
      of components in `packages/ui` for web, desktop and Storybook; desktop
      mounts the same routes and search schemas as web.
- [x] **Résumé editor internals in shared packages** — DTOs, converters,
      prompt and query keys in `@repo/isomorphic`; import planner, résumé
      workspace and event history in `@repo/app-db`.
- [x] **Résumé workbench on desktop** — Edit, Preview (component and PDF),
      JSON and Prompt tabs, the actions sheet, and the full history page
      (`/resumes/$resumeId/events`). The AI tab stays web-only until phase 4.
- [x] **No `@/web` in shared packages**
  - Web-only chrome (dashboard sidebar, managed-sync controls, credits
    dialog, consent banner, legal layout, auth toolbar) lives in
    `apps/web/src/routes/**/-components/`.
  - Five unused ui files removed.
  - `@/web` alias removed from ui, libs, Storybook and desktop.
  - `pnpm lint` runs `scripts/check-package-boundaries.mjs`, which fails on
    any `@/web` import under `packages/`.

## Done: library list splits

- [x] All 13 library list pages at or under 200 lines (`<Entity>ListItems.tsx`,
      one page wrapper, one shared filter, `LibraryListActions`).

## Phase 2 wrap-up (done)

1. [x] **Finish the split slice** — committed.
2. **Oversized existing files: deprioritized.** The 200-line ceiling applies
   to new files only; existing files are split only when a change already
   touches them for another reason.
3. [x] **Move tests next to the moved code** — the import-planner,
       round-trip, workspace and library-writes tests run in `packages/app-db`
       on the in-memory database (app-db: 25 tests). The workbench-store test
       stays in `apps/web` until `packages/ui` has a test runner.
4. [x] **Close out phase 2** — exit gate passed (2026-12-08):
   - [x] Library pages and the résumé editor render in web, desktop and
         Storybook from the same components (stories `Library/Pages`,
         `Resume/Workbench`).
   - [x] No `@/web` imports in `packages/`.
   - [x] `pnpm lint`, `pnpm check-types`, unit tests and the résumé E2E specs
         pass.
5. [x] **Phase 3** — done in code; see below.

## Phase 3: Go-owned SQLite with event-sourced-go

Desktop sync and storage run in Go with `event-sourced-go` (repo
`locally-first`, branch `feat/event-sourced-go`), dogfooded here until it is a
reusable package. See [03-local-persistence](03-local-persistence.md).

- [x] **Assess the package** — wire-compatible with
      `event-sourced-collection` and Nest `/api/sync/events`; atomic writes,
      retries, dead letters, prune/reset, auto-sync, auth headers; passes on
      `modernc.org/sqlite` and Turso.
- [x] **Package fixes** (committed in `locally-first`)
  - [x] Nested objects/arrays came back as JSON strings and went out as
        strings on update. JSON columns now round-trip; objects in non-JSON
        columns fail with `ErrStructuredValue`.
  - [x] `JSONTable`: one JSON document per row, for schema-validated
        collections like ours (24 collections, no per-field DDL).
  - [x] History reads: `Outbox`, `Inbox`, `ForgetEvents`; entries marshal to
        the TypeScript field names.
  - [x] README quick start fixed (`Open` takes `&es.Table`).
  - [x] Real-data tests on `testdata/cravfted-library.json`, generated from
        this app by `packages/app-db/src/testing/export-sync-fixture.test.ts`
        (`SYNC_FIXTURE_OUT=...`): exact round-trip, TypeScript events replay
        to the same state in Go, two Go devices converge, history/forget.
        Also run under `-race` and on Turso.
- [x] **Desktop Go service** (committed) — `apps/desktop/store/`: open the engine on
      `xdg.DataHome/CraVfted/` with one `JSONTable` per app collection; a Wails
      `DataService` with list-by-collection, a batch write in one
      `engine.Write`, sync, sync status, outbox/inbox reads, forget; emit
      `es:change`. Consume the package via a `replace` for local development.
- [x] **AppDb contract** — one small interface both engines satisfy
  - [x] Inventory what shared code uses: the app collections, `outbox` /
        `inbox` (history reads, squash deletes), `settings` rows, and
        `pruneSyncedEvents` (squash). `sync` / `setSyncEnabled` are only used
        by the memory DB and the fixture generator.
  - [x] `AppDb` in `@repo/app-db` is that interface; the full engine type is
        `EventSourcedAppDb` (web's sync code and the memory DB use it). Web's
        `useEventSourcedDb` returns the full DB; shared code uses `useAppDb`.
        `SyncActivityPanel` (dead letters) moved to web with the other sync UI.
  - [x] Squash needs no new API: it deletes from the `outbox` / `inbox`
        collections, and on desktop those collections' delete handlers call Go
        `Forget` (built with the JS bridge).
  - [x] Web, desktop, ui and app-db type-check; web unit tests and résumé E2E
        stay green.
- [x] **Generic query builder** (in `event-sourced-go`, reusable)
  - [x] `es.Query` spec: collection, `where` tree (`and` / `or` / `not`;
        `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `in`, `like`, `ilike`,
        `isNull`), `orderBy`, `limit`, `offset`.
  - [x] `JSONTable.Query` builds parameterized SQL with `json_extract` over
        the payload; field paths are validated (no SQL injection), values are
        always bound.
  - [x] `JSONTable.Count` for list totals.
  - [x] Go tests on the real fixture: filters, nested fields, ordering,
        paging, counts, and rejected bad fields.
- [x] **Go service additions** (`apps/desktop/store/`)
  - [x] `Query(spec)` and `Count(spec)` over the builder; `Get(collection,
        key)` for applying one changed row.
  - [x] Go tests for them, and that `store:changed` fires for local writes.
- [x] **JS bridge** (committed; `apps/desktop/frontend/src/data-access-layer/app-db/go/`)
  - [x] Typed client: `query("resume", spec)` returns `Resume[]`, typed from
        the `@repo/app-db` Zod schemas and validated with them. No Go structs
        to keep in sync.
  - [x] Translate TanStack DB `loadSubset` options (`where` / `orderBy` /
        `limit`) into a Go query spec with `parseWhereExpression`;
        untranslatable filters fall back to loading all rows (TanStack still
        filters in JS).
  - [x] Collection factory: TanStack DB collections that hydrate through the
        query builder, apply `store:changed`, and send insert/update/delete as
        one `Apply` batch per transaction. Eager by default because shared code
        reads `.toArray` / `.get()` synchronously; on-demand (`loadSubset` per
        live query) as an option for large isolated collections.
  - [x] Rows validated with the same Zod schemas as web.
  - [x] `outbox` / `inbox` read-only collections fed by `History()`,
        refreshed on change.
  - [x] `openDesktopDb()`: Go store inside Wails; seeded memory DB in a plain
        browser (Storybook-style dev) so the UI still runs without Go.
  - [x] Drop the "data is in memory" banner when the Go store is used.
  - [x] Unit tests: spec translation, and the bridge against a fake store.
- [x] **Local JSON backup on desktop** (committed) — Settings → Local backup:
      download the library as JSON or restore a backup; same file format as
      web, so backups move between web and desktop. Logic in
      `@repo/app-db/backup`, controls in `packages/ui/src/backup`.
- [x] **Desktop managed sync** (committed)
  - [x] Go: auto-sync while signed in (engine `StartAutoSync`, periodic tick),
        history maintenance after each clean background sync, bound
        `SyncNow`, stopped before shutdown.
  - [x] Preference in the shared `settings` row (`syncEnabled`, off by
        default as on web), pushed into the engine gate on open and on toggle.
  - [x] Signing in kicks a sync.
  - [x] Desktop Settings → Sync card: toggle, pending/last-sync status,
        "Sync now" (disabled while signed out).
  - [x] Tests: Go auto-sync gate (signed out: no network; signed in +
        enabled: pushes); frontend gate wiring.
  - [x] Bug found on the way: `AutoSyncOptions.IsOnline` was never checked in
        the package, so background sync ignored the signed-in gate. Fixed and
        tested in `event-sourced-go`.
- [x] **Turso engine and vectors** (2026-12-09)
  - [x] Driver switched to `turso.tech/database/tursogo` (no cgo);
        `modernc.org/sqlite` removed. An existing `local.db` opens unchanged.
  - [x] `store/vectors.go`: `PutEmbedding`, `Similar` (cosine distance, one
        JOIN query, skips deleted rows and mismatched dimensions), orphan
        pruning in post-sync maintenance. Embeddings are local-only, outside
        the event log. Bindings regenerated; not used by the UI yet.
  - [x] Fixed a shutdown deadlock: `ServiceShutdown` held `s.mu` while
        waiting for auto-sync, which needs `s.mu`. Covered by
        `shutdown_test.go`.
  - [x] Shutdown now waits for maintenance goroutines (`sync.WaitGroup`)
        before closing the database.
  - [x] `store/README.md`: data-flow diagrams; teaching comments across the
        package (see "Teaching comments in Go" in `AGENTS.md`).
- [x] **Typed tables from the Drizzle schema** (2026-12-10; decision in
      [03](03-local-persistence.md#decision-2026-12-10-typed-tables-from-the-drizzle-schema))
  - [x] `packages/db`: `src/sqlite/desktop.ts` (24 synced tables by collection
        id), `drizzle.desktop.config.ts`, manifest script; `db:generate:desktop`
        / `task generate:schema`.
  - [x] `store/tables`: embedded migrations + `local.sql`, ledger-tracked
        runner, typed `RowStore`, column-based `es.Query` compiler. No DDL in
        Go strings; `settings` stays a JSON table.
  - [x] Foreign keys off on desktop; old JSON-layout files refused with
        `ErrLegacyLayout`.
  - [x] Tests: migrations on Turso (idempotent, legacy refusal), field/kind
        mapping, queries incl. JSON paths; the store suite on typed tables;
        manifest drift test in the desktop frontend. 1,561 real rows replayed
        with every field round-tripping.
  - [x] Bug found on the way (`event-sourced-go`): `ResetLocalReplica` and
        the authoritative pull didn't clear `JSONTable` rows (selected the
        payload key as a SQL column). Fixed with `es.KeyLister`, tested.
- [x] **Exit gate measurements** (the rest of the gate is open in
      [03 → Remaining work](03-local-persistence.md#remaining-work-start-here))
  - [x] Hydrate time on a large library: measured on a copy of a real
        desktop DB (1,562 rows, 25 collections, ~1.4 MiB JSON). Go opens in
        2 ms and loads everything in 58 ms (`STORE_HYDRATE_DB=... go test
        -run Hydrate ./store`); Zod validates every row in 57 ms with no
        failures. Wails IPC transfer is the only part not measured (only
        visible in the app); no web baseline was taken. On Turso
        (2026-12-09): opens in 70 ms, loads everything in 41 ms.
- [x] **Package follow-ups** (`event-sourced-go`; the tagged release is open in phase 3)
  - [x] Server-coordinated compaction: Go devices already replay accepted
        compaction ops and skip the `__compaction__` /
        `__compaction_request__` markers (tested). Proposing compactions from a
        device (`POST /sync/compact`) is not needed yet: web's `compactOnClient`
        is still an empty stub, so no device proposes today. Port it when web
        does.
  - [x] `es_rowversions` retention: `PruneRowVersions` drops watermarks of
        deleted rows no pull can reach again; desktop runs it (and prunes
        synced events older than 7 days) after each clean sync.
  - [x] Bug found while testing it: a device's own echoed events stayed
        unresolved in the inbox forever. Now recorded resolved, as in the
        TypeScript engine; `ForgetEvents` counts fixed to match.

## Known issues

- Seeded sample rows show a 1970 "received" time in history: the
  `event-sourced-collection` mock sync backend stamps seeded events with
  `timestamp: 0`.
- Clone on desktop asks you to sign in: desktop has no user id until phase 3.
- None of the web E2E specs open the résumé actions sheet (clone, import,
  copy JSON, delete).
