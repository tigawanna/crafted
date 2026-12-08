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
4. [ ] **Close out phase 2** — update
       [02-shared-resume](02-shared-resume.md) and [README](README.md), then
       check the exit gate:
   - [ ] Library pages and the résumé editor render in web, desktop and
         Storybook from the same components.
   - [x] No `@/web` imports in `packages/`.
   - [ ] `pnpm lint`, `pnpm check-types`, web unit tests and E2E pass.
5. [ ] **Phase 3: Go-owned SQLite on desktop** — replace the body of
       `openDesktopDb()` so data survives a restart and works offline. See
       [03-local-persistence](03-local-persistence.md).

## Known issues

- Seeded sample rows show a 1970 "received" time in history: the
  `event-sourced-collection` mock sync backend stamps seeded events with
  `timestamp: 0`.
- Clone on desktop asks you to sign in: desktop has no user id until phase 3.
- None of the web E2E specs open the résumé actions sheet (clone, import,
  copy JSON, delete).
