# Desktop backlog

Working list for the desktop plan on branch `feat/desktop`. Phase docs hold
the design; this file tracks what is done and what is next. See
[README](README.md) for the phases and exit gates.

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

## Next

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
5. [ ] **Phase 3** — see below.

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
- [ ] **AppDb contract** — narrow `AppDb` in `@repo/app-db` from the full
      `event-sourced-collection` type to what shared UI uses (collections,
      outbox/inbox reads, the history calls), so web's engine and the Go
      bridge both satisfy it.
- [ ] **JS bridge** — desktop `openDesktopDb()` builds TanStack DB collections
      over `DataService`: load rows from Go, apply `es:change`, send
      insert/update/delete back. Shared UI and live queries stay unchanged.
- [ ] **Exit gate** — offline create/edit/delete, restart, data is there; the
      file lives under app-data and deleting it resets cleanly; managed sync
      round-trips with web.
- [ ] **Package follow-ups** — server-coordinated compaction
      (`POST /sync/compact`), `es_rowversions` retention, a tagged release so
      desktop can drop the `replace`.

## Known issues

- Seeded sample rows show a 1970 "received" time in history: the
  `event-sourced-collection` mock sync backend stamps seeded events with
  `timestamp: 0`.
- Clone on desktop asks you to sign in: desktop has no user id until phase 3.
- None of the web E2E specs open the résumé actions sheet (clone, import,
  copy JSON, delete).
