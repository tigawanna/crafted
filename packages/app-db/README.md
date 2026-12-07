# @repo/app-db

The local database contract shared by web, desktop, Storybook, and tests.

| Path                     | What                                                                               |
| ------------------------ | ---------------------------------------------------------------------------------- |
| `schemas.ts`             | Row types (re-exported from `@repo/isomorphic/resume/rows`) and local-only schemas |
| `collections/types.ts`   | `AppCollectionDefs`, `AppDb`, `AppCollectionName`                                  |
| `collections/configs.ts` | `appCollectionConfigs`: keys and indexes for every table                           |
| `react` (export)         | `AppDbProvider`, `useAppDb`                                                        |
| `memory/`                | `createMemoryAppDb({ seed })`, Map-backed persistence, `sampleLibrarySeed`         |

Hosts open the database their own way and render `<AppDbProvider db={…}>`:
web with OPFS SQLite (`apps/web/src/data-access-layer/event-sourced/`),
desktop with memory until Go SQLite (`apps/desktop/frontend/src/data-access-layer/app-db/`),
Storybook with memory (`packages/ui/.storybook/decorators/app-db.tsx`).
Shared components only call `useAppDb()`.

Do not add host code here (OPFS, Wails bindings, Firebase, sync transports).
See [docs/desktop/02-shared-resume.md](../../docs/desktop/02-shared-resume.md).
