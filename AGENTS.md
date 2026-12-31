<!-- intent-skills:start -->

## Skill Loading

Use the repository’s installed Intent. If it is unavailable, report the missing dependency instead of downloading a replacement.
Before editing files for a substantial task:

- Run `pnpm exec intent list` from the workspace root to see available local skills.
- If a listed skill matches the task, run `pnpm exec intent load <package>#<skill>` before changing files.
- Use the loaded `SKILL.md` guidance while making the change.
- Monorepos: when working across packages, run the skill check from the workspace root and prefer the local skill for the package being changed.
- Multiple matches: prefer the most specific local skill for the package or concern you are changing; load additional skills only when the task spans multiple packages or concerns.

<!-- intent-skills:end -->

# Agent guide

Load a project skill before changing the matching code. Intent skills above cover library APIs. Repo skills cover how this codebase is put together:

- `tanstack-src-layout` — where files go under `apps/web/src/`
- `web-ui` — routes, React Query, forms, styling, client types
- `paginated-list-pattern` — dashboard page-number lists, search URL, scaffolds
- `promo-video` — edit and render the Remotion promos in `marketing/remotion-promo/`
- `app-promo-video` — how to make a new Remotion promo from real captures
- `testing` — test commands, PGBoxDB, env, Playwright/Firebase emulator
- `testing-strategy` — ownership, contracts, AI, and security invariants
- `nest-app` — `apps/nest` DTOs (drizzle-zod + nestjs-zod), auth guard and roles, rate limits
- `urgentry` — local error store (`pnpm --dir apps/web urgentry`)

Start with `docs/README.md` for the active knowledgebase. What to work on next
is the single plan in `docs/next-steps.md`. Event log, projection, and
compaction live in `docs/event-log.md`. Nest references live in `docs/nestjs/`,
web/frontend guides in `docs/web/`, the desktop app in `docs/desktop.md`, and
cross-cutting architecture in the `docs/` root. Code-local READMEs remain
implementation maps.

## Ground rules

- Read `docs/firebase.md` before auth, entitlement, or Firebase Console work.
  Read `docs/deployment.md` before Gateway, Cloud Run, Hosting, or GitHub
  Actions secret work. Admin identity/claims/ban sync is summarized in
  `docs/firebase.md` (server identity).
- `docs/do-not-reference/**` is archived history. Never use it for architecture,
  commands, environment variables, or implementation decisions.
- `apps/nest` is the product/auth backend. `apps/sync` is the small Go server
  for sync push/pull, the résumé credit balance and admin stats
  (`apps/sync/README.md`). There is no other API app (the legacy Hono
  `apps/api` was removed). `infra/gcp` is production GCP (Alchemy). `infra/experimental-gcp-pulumi`
  and `infra/experimental-aws-cdk` are experiments — do not add product/auth code
  there and do not deploy them unless the user explicitly asks.
- Client auth must go through `apps/web/src/services/auth/`; Firebase SDK wrappers
  belong in `apps/web/src/lib/firebase/`. Firebase is the only product auth
  runtime; do not add Better Auth cookies or a provider fallback.
- GCP production deploy code belongs in `infra/gcp`. Pulumi lives in
  `infra/experimental-gcp-pulumi`. Do not deploy, run scheduled jobs, or use
  production credentials unless the user explicitly authorizes it.
- In production, API Gateway validates Firebase JWTs but does not
  authorize custom claims. Premium/waitlist/admin enforcement stays in Nest
  and `apps/sync`; Postgres remains the source of truth. Never put Admin credentials or
  service-account JSON in the repo.

## Stack

React 19 (compiler; no `useMemo` / `useCallback`), Tailwind CSS v4, TanStack Router / Query / Form, NestJS in `apps/nest` for product/auth, Go + dbx in `apps/sync` for sync, Firebase Authentication for product identity, DaisyUI themes, shadcn/ui, Zod v4 (`z.email()`, `z.url()`), Sonner, Lucide. Urgentry is the local Sentry-compatible store via `VITE_SENTRY_DSN`; do not read `~/.urgentry` SQLite. AI runs in the page (TanStack AI + OpenRouter with the user's own key, `packages/ai-chat`); Nest has no AI routes. Vite+: `vp dev` / `vp build` for web and libraries, and `nest build` for `apps/nest`. Production GCP is Alchemy in `infra/gcp`. Pulumi (`infra/experimental-gcp-pulumi`) and AWS CDK (`infra/experimental-aws-cdk`) are experiments, not active deploy targets.

## Desktop (`apps/desktop`)

Go + Wails v3. How it works and the decisions behind it live in `docs/desktop.md`; open work is in `docs/next-steps.md`; the store's data flow is in `apps/desktop/internal/store/README.md`.

- The local database driver is `github.com/liustack/sqlite` (pure Go), opened with `sqlite.Open(path, vec.Option())` in `internal/store/open.go`, under `event-sourced-go` (decision D5a in `docs/desktop.md`, which replaced Turso on 2026-12-15). Do not switch back to Turso or `modernc.org/sqlite`, and do not add a second SQLite driver. Vectors use its `ext/vec` functions (`vec_f32`, `vec_distance_cosine`) in `internal/store/vectors.go`; background jobs belong on its `queue` package. Do not add sqlc or goose: dbx plus the Drizzle migration runner stay (D5a says why).
- Derived data such as embeddings stays in local tables outside the event log and never syncs.
- Embedding models live in the machine-wide shared folder `os.UserCacheDir()/litert-models` (`embeddings.SharedModelsDir`), shared with Tangerine and any app that follows the same layout, so each model downloads once. Never point `ModelsDir` at an app-private folder. Write into it only through `createPartFile` + rename (other apps may write the same file at once), and treat deleting a model as deleting it for every app (warn with `SharedWith`). The layout and the `apps/<App>.json` registry are a contract between apps: change them only together with Tangerine. Details: `docs/desktop.md` (Embeddings and search).
- The local schema is generated, not written in Go: synced tables come from the Drizzle schema (`packages/db/src/sqlite/desktop.ts`) via `wails3 task generate:schema` in `apps/desktop`, which writes `internal/store/tables/migrations/`, `manifest.json`, the row JSON Schemas (`row-schemas.json`) and the Go row structs in `internal/store/models/models_gen.go`. Desktop-only tables go in `internal/store/tables/local.sql`. Never hand-edit the generated files or add `CREATE TABLE` strings to Go.
- Reads: the generic accessor (`Query` / `Count` / `Get` by collection name) is for collection-agnostic code (sync, frontend collection access). A feature-specific read (join, aggregate, report) is a named function using `pocketbase/dbx` (`s.builder(ctx)`) that scans into `internal/store/models` structs and names columns via `models.<Name>Cols`. Writes always go through the engine (`Apply`), never dbx.
- After changing an exported method on a bound service, regenerate bindings (`wails3 task common:generate:bindings` in `apps/desktop`) and commit `frontend/bindings`.
- Go code lives under `internal/`; `main.go` keeps the Wails setup (options, services, windows, lifecycle hooks). Anything `main.go` needs from a bound service is a package-level function, because Wails binds every exported method.
- Verify with `go vet ./...` and `go test -race ./internal/store/...` (and other touched packages) from `apps/desktop`.

### Teaching comments in Go

The user is learning Go. In Go code, add comments that teach as well as describe:

- Name the Go feature the first time it appears in a file: `defer`, closures, method values, the "comma ok" lookup, `%w` wrapping, struct tags, blank imports, embedding, implicit interfaces, zero values.
- Concurrency gets the most care, since it is the hardest part to picture the first time:
  - **Mutexes:** which fields a `sync.Mutex` guards, why each lock is held only briefly, and why nothing waits (on a goroutine, a callback, or engine work) while holding it. Spell out the deadlock that would happen otherwise.
  - **WaitGroups:** what is counted, where the count goes up (`Go` / `Add`) and down (`Done`), who calls `Wait` and why, and why `Add` must happen before `Wait` can start.
  - **Goroutines, channels, `select`, `context`:** who starts each goroutine, what stops it, and who waits for it to stop.
- Point out where the code relies on a Wails primitive: exported methods on a registered service become generated TypeScript functions; `ServiceStartup` / `ServiceShutdown` are lifecycle hooks; `application.RegisterEvent` plus `app.Event.Emit` push typed events to the frontend; package-level functions stay unbound on purpose.
- Explain _why_, not just _what_. Skip comments that only restate the line below them.

## Sync server (`apps/sync`)

- Postgres reads and writes use `pocketbase/dbx`. Raw SQL only through dbx's `NewQuery(...).Bind(...)`, and only for what the builder cannot express.
- Tables come from Drizzle. After changing one the server uses, run `pnpm --filter @repo/db db:generate:sync`; never hand-edit `internal/models/models_gen.go`.
- The Go teaching comments rule above applies here too.
- Verify with `go vet ./...` and `sh scripts/test-e2e.sh -race` from `apps/sync`.

## Always

- One named object parameter for functions and components. Positional args only to match a required third-party signature.
- One ternary for a yes/no choice. More than three outcomes, or any nested ternary, uses `if` / `else if` or `switch`.
- Group related files in a named folder. Do not keep adding loose files to `utils/`, `hooks/`, `lib/`, or `modules/`.
- Aim for files under ~150 lines, with 200 as the ceiling, when you write new code or when the task is an explicit refactor. Then split by responsibility into a named folder (for example `route.ts`, `list.ts`, `schema.ts`, `helpers.ts`, `*.test.ts`) instead of growing one file or adding loose siblings. The ceiling does not apply when porting, migrating, or adding comments to existing code: keep the existing file shape and don't split as a side task.
- New product/auth backend code goes in `apps/nest`; sync push/pull and résumé
  credits go in `apps/sync`. A change to a route both serve is made in both. Do not add `createServerFn`, `src/routes/api/*`, or `*.server.ts` data access.
- No `any` and no casts that hide type errors. `catch` and `onError` use `unknown`.
- Schema changes go through Drizzle. Do not hand-edit SQL migrations unless explicitly allowed.
- Invalidate React Query with `meta.invalidates`. Do not call `invalidateQueries` inside `onSuccess`.
- Keep one active plan: `docs/next-steps.md`. Remove finished steps from it
  instead of keeping done lists; git history is the record. When an
  explanatory document is superseded, move it under `docs/do-not-reference/`,
  prepend the archive warning, and update inbound links.
- `pnpm quality` currently runs mutating `vp fmt .`; do not use it as a read-only
  gate. Run `pnpm lint`, `pnpm check-types`, affected tests/builds, and
  `pnpm exec vp fmt <touched-files> --check`. Use PGBoxDB for E2E; never substitute
  Docker or the persistent development database.

## Drizzle reads

Push filtering, joining, and shaping into one SQL statement. Do not issue a query per row when a join can load the graph, and do not reshape rows in JavaScript when the select can return the shape.

- A simple relation (`with`, column omit, limit) uses `db.query`.
- Anything the relational API cannot express as one join — extra filters on the joined table, aggregates, custom nesting — uses `db.select` plus `innerJoin` / `leftJoin`. Spread `getTableColumns` (drop columns you do not want) and pass the related table, or a subset of its columns, as a nested field so the result stays typed: `{ ...eventColumns, user }`.
- Do not write the whole statement in `sql`. That drops the schema types. `sql` is only for a single selected field or a fragment inside `where` / `orderBy` when the query builder has no equivalent.
