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
desktop with collections backed by the Go store over Wails
(`apps/desktop/frontend/src/data-access-layer/app-db/go/`; a seeded memory
database when run in a plain browser), Storybook with memory
(`packages/ui/.storybook/decorators/app-db.tsx`). Shared components only call
`useAppDb()`.

The package also holds the row helpers the AI tools write through, résumé
workspace and history (`resume/`), backups (`backup`), and
`scripts/row-json-schemas.ts`, which exports the Zod row schemas as JSON Schema
for the desktop MCP write tools (`generate:row-schemas`).

Do not add host code here (OPFS, Wails bindings, Firebase, sync transports).
See [docs/desktop.md](../../docs/desktop.md).
