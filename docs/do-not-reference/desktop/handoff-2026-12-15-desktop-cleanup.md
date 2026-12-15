> **DO NOT REFERENCE — ARCHIVED.** Every item in this handoff was done on
> 2026-12-15 (commits 80893860 to 456b4e3e on `feat/desktop`). For the
> current state and next steps, use `docs/desktop/start-from-here.md`.

# Handoff: Cravfted desktop cleanup (2026-12-15)

The owner asked for the same treatment Assets Toolbox got, plus a database
switch and local embeddings. Assets Toolbox is done and is the reference for
items 1, 4, 5 and 6. Work in the order below and check in with the owner on
the **Ask first** points before writing code for them.

Paths are relative to `fullstack/cravfted/apps/desktop/` unless they start
with a repo name.

## Read first: `CLAUDE.md` conflicts with this handoff

The repo's `CLAUDE.md` ("Desktop (`apps/desktop`)") has one rule that item 2
reverses. The owner asked for the change on 2026-12-15, so it wins, but
update `CLAUDE.md` as part of item 2 so the next agent doesn't undo it:

- **Turso (decision D5):** it says "The local database is Turso … Do not
  switch back to `modernc.org/sqlite` or add a second SQLite driver." Replace
  that with liustack, and record the new decision next to D5 in
  `docs/desktop/03-local-persistence.md`.
- **dbx and the Drizzle-generated schema stay.** Its rules on `pocketbase/dbx`
  feature reads and "never hand-edit the generated files" still hold.

Other `CLAUDE.md` rules to follow throughout:

- **Load skills before substantial edits.** Run `pnpm exec intent list` from
  the workspace root and load the matching skill.
- **Teaching comments in Go.** The owner is learning Go. Name each Go feature
  the first time it appears in a file, and explain concurrency (mutexes,
  WaitGroups, goroutines, `select`, `context`) and Wails primitives. Ported
  Tangerine and Assets Toolbox code needs these comments added.
- **Commands:**
  - regenerate bindings with `task generate:bindings` and commit
    `frontend/bindings`;
  - regenerate the schema with `task generate:schema`;
  - verify with `go vet ./...` and `go test -race` on touched packages.
- **React:** the compiler is on, so no `useMemo` or `useCallback`. That
  matters when porting `KeepAliveTabs.tsx`, which uses `useMemo`.
- **Frontend style:** one named object parameter per function and component,
  and new files under about 150 lines, grouped in named folders.
- **Formatting:** don't run `pnpm quality` (it rewrites files). Use
  `pnpm lint`, `pnpm check-types`, and `pnpm exec vp fmt <files> --check`.

## Owner preferences that apply throughout

- **`main.go` keeps the Wails setup.** Options, services, the route map,
  windows and lifecycle hooks stay in `main.go`, so it reads as the map of
  the app. Move domain code and side servers into `internal/`. An earlier
  attempt that shrank `main.go` to `app.Run(...)` was rejected.
- **Wails binds every exported method of a service to JavaScript.** Anything
  `main.go` needs from a service goes in a package-level function, not an
  exported method. See `npm/assets-toolbox/apps/desktop/internal/app/host.go`.
- **Database: swap the driver, nothing else.** Replace Turso
  (`turso.tech/database/tursogo`, about 20 MB) with `github.com/liustack/sqlite`.
  Keep `pocketbase/dbx`, the Drizzle-generated schema and the existing
  migration runner. No sqlc and no goose (see item 2 for why).
- **Bundle size matters.** Measure the release binary before and after the
  database switch: `go build -tags production -trimpath -ldflags "-s -w"`.
  Report both numbers.

## 1. Move the Go code into `internal/`

Today the root holds `main.go`, `devenv.go`, `devenv_test.go`,
`greetservice.go` and three packages (`auth/`, `store/`, `applog/`).

- Move `auth/`, `store/` and `applog/` to `internal/auth`, `internal/store`
  and `internal/applog`. Move `devenv.go` and its test into
  `internal/devenv`.
- Delete `greetservice.go` (the Wails template sample) and its
  `application.NewService(&GreetService{})` line in `main.go`. Check the
  frontend for `GreetService` binding imports first.
- `git mv` the files so history follows them. Update import paths, then
  regenerate the bindings (`task generate:bindings`,
  see `Taskfile.yml`). The binding paths change to `.../internal/...`, so
  fix the frontend imports.
- Search docs and scripts for the old paths: `store/README.md`,
  `docs/desktop/*.md`, Taskfiles, CI workflows.
- **Done when** `go vet ./...`, `go test ./...`, the frontend typecheck and
  the frontend tests pass, and the app starts.

## 2. Swap the database driver: Turso to liustack

Only the driver changes. The owner decided on 2026-12-15 to keep dbx, the
Drizzle migrations and the runner as they are.

**What changes:**

- `store/open.go`: replace the `tursogo` blank import (driver `"turso"`) with
  liustack, opened with `vec.Option()`. Pass the liustack pool to
  `dbx.NewFromDB(pool, "sqlite")` unchanged: dbx's `"sqlite"` names the SQL
  dialect, not the driver.
- `store/vectors.go`: Turso vector SQL (`vector32(...)`,
  `vector_distance_cos`). Rewrite with liustack's `ext/vec`: open with
  `sqlite.Open(path, vec.Option())`, then use `vec_f32(?)` and
  `vec_distance_cosine(a, b)`. The working example is
  `fullstack/tangerine/apps/wails-desktop/internal/store/queries/embeddings.sql`.
- `store/README.md` documents Turso; update it.

**Shared package
(`npm/locally-first/packages/event-sourced-go`, separate repo; the owner
approved changing it):**

- Its runtime code is driver-agnostic: `sqldb.go` `connectorFor` opens
  whatever `ConnOptions.Driver` names.
- `tursogo` and `modernc.org/sqlite` appear in its `go.mod` only because of
  `driver_turso_test.go`, `realdata_driver_turso_test.go`,
  `driver_sqlite_test.go` and `realdata_driver_sqlite_test.go`.
- Replace the Turso test driver with liustack and drop `tursogo` from
  `go.mod`. Release a new version and bump it in Cravfted's `go.mod`.
  Cravfted pins `v0.1.0` and has no `replace`.
- **Check the driver name.** Both liustack and modernc register as
  `"sqlite"`, and registering the same name twice panics. If both stay in the
  tests, give each test its own build or open liustack through
  `sqlite.NewConnector` instead of `sql.Open`.

**What stays:**

- `store/concrete.go` and its dbx reads.
- `store/tables/migrate.go`, which already does what goose would do here. It
  embeds the Drizzle migrations, applies them in `meta/_journal.json` order,
  one transaction each, records them in `desktop_migrations`, and splits on
  Drizzle's statement breakpoints.
- `store/tables/migrations/`, `manifest.json` and `store/models/` stay
  generated by `task generate:schema`, and `local.sql` stays as is.

**Why no sqlc or goose** (so nobody re-adds them):

- **sqlc:** `task generate:schema` already generates the typed row structs
  that dbx scans into. sqlc would mean annotating the Drizzle `.sql` files,
  which the owner doesn't want.
- **goose:** it would need either `-- +goose Up` lines in the generated files
  or glue that registers each Drizzle file as a Go migration. Existing
  `local.db` files would also need their `desktop_migrations` rows copied to
  goose's table on first start. It adds about 1.5 MB (measured in Assets
  Toolbox) and gives no behaviour the runner lacks. Revisit if migrations
  stop coming from Drizzle.

**Check the runner on liustack.** liustack starts transactions with
`BEGIN IMMEDIATE`, defaults to WAL, and sets a 5 s `busy_timeout`. Run the
existing `store/tables` tests and `go test -race ./store` on the new driver.
Open an existing Turso-written `local.db` with liustack to confirm it reads
the file and its vector BLOBs (both should be plain SQLite format).

**Queue:** `docs/desktop/04-03-embeddings-and-search.md` says the embedding
queue should use liustack's built-in background jobs. It was written
assuming tursogo; with liustack it now runs on the same database, which
simplifies spike 2. Update that doc.

## 3. Local embeddings: EmbeddingGemma on LiteRT

This is the next roadmap item in `docs/desktop/04-03-embeddings-and-search.md`.

**Ask first: runtime.** That doc plans **ONNX Runtime**. The owner now wants
**LiteRT**, as in Tangerine, which overrides the doc's runtime choice. Confirm
before writing code, then update the doc.

Port from Tangerine:

- `fullstack/tangerine/apps/wails-desktop/internal/embeddings/`:
  `EmbeddingRuntime`, `EmbeddingModelManager`, and `LiteRTService` (the only
  type bound to the WebView).
- The model catalog: EmbeddingGemma 2 `.litertlm` bundles on Hugging Face
  (270M text, 440M text+vision, 740M), downloaded on demand.
- SentencePiece tokenizer and FlatBuffer parsing.
- Wiring in `fullstack/tangerine/apps/wails-desktop/main.go` (around lines
  33–128): `application.RegisterEvent[embeddings.Progress]`, progress events,
  `embeddings.json` preferences, `ModelEnvVar` override.

Keep these owner decisions from 04-03:

- a model picker with several models installed at once, each with its path
  and size shown, deletable;
- a desktop-only Settings → Embeddings page;
- **256-dim** vectors, with `dims` stored per vector;
- re-index every 14 days, on change, and from a button;
- `open=<id>` links on search results.

Store vectors in `store_embeddings` through item 2's `ext/vec` queries.

## 4. Tabs in React `<Activity>`

The tabs drive TanStack Router, and only the active route renders: the
`<Outlet />` in `frontend/src/routes/_dashboard/route.tsx`, `DashboardMain`.
So inactive tabs already use nothing, but they lose their state.

The owner wants open tabs kept in `<Activity>`:

- keep the **5 most recently used** tabs mounted, each in
  `<Activity mode="visible|hidden">`;
- hidden tabs keep their state, and React pauses their effects;
- older tabs unmount.

**Port** `npm/assets-toolbox/apps/desktop/frontend/src/components/shell/KeepAliveTabs.tsx`
and its test `KeepAliveTabs.test.tsx`. The non-obvious parts:

- **The router must be frozen per tab.** Without that, a hidden tab
  re-renders as the newly active route and loses its state. Each tab reads
  the router through a proxy whose `router.stores` stop updating while the
  tab isn't shown.
- **Which tab is shown comes from the committed matches** (the leaf match's
  pathname), not `location`. `location` changes as soon as navigation starts,
  while the old route is still on screen.
- **Don't trust the test until you've broken it on purpose.** Make
  `isLive` always return `true`: both component tests must fail.
- **It relies on TanStack Router internals** (`router.stores`). Cravfted is
  on `^1.170.41` and Assets Toolbox on 1.171, so check the store shape
  matches.

**Cravfted pieces to adapt to:**

- Tab state: `frontend/src/modules/desktop-shell/tabs-store.ts` and
  `tabs-state.ts`. Find the equivalent of `tabKey`; in Assets Toolbox a tab is
  identified by its pathname, with the search string ignored.
- Sync: `routes/_dashboard/-components/shell/hooks/use-tab-sync.ts`.
- Scrolling: `DashboardMain`'s `<main>` is the scroll container, so scroll
  position stays shared between tabs. This was accepted in Assets Toolbox.

## 5. App icon

The desktop app uses the Wails template icon (the "W") everywhere. Replace it
with the web logo, `fullstack/cravfted/apps/web/public/logo.svg` (green stroke
`#06d079`, dark `#11271f`), on a **cream / light brown** rounded-square
background.

- Pick the exact colour from the web app's palette and show the owner a
  rendered preview before regenerating everything.
- Copy Assets Toolbox's approach (`appicon.svg` and
  `scripts/generate-appicon.mjs`): an SVG with a 1024 canvas and a rounded
  rect (`rx` about 22%), rendered to `build/appicon.png` with `sharp`.
- Then regenerate the platform files with `wails3 generate icons`:
  `build/windows/icon.ico`, `build/darwin/icons.icns` and `Assets.car`, the
  `build/linux/` icons, and the DMG icons.
- Also replace `frontend/index.html`'s favicon (`/wails.png`) and the
  template assets in `frontend/public/` (`wails.png`, `react.svg`). Check
  that nothing else references them.
- Check that the window/tray icon set in `main.go` uses the new PNG.

## 6. Updater window

The owner wants Assets Toolbox's two-column update window in every desktop
app.

- **Source:** `npm/assets-toolbox/apps/desktop/internal/updater/updater-window.html`,
  self-contained, no CDN.
- **Per-app values:** change `data-app-name` and `data-repo` on
  `<main id="root">`.
- **Go wiring:** see `internal/updater/updater.go` there:
  `updater.BuiltinWindow{HTML: ..., Options: updater.WindowOptions{Width: 720, Height: 500, Frameless: true}}`.
- **Tests:** `frontend/src/test/updater-window.test.ts`.

**Ask first: Cravfted has no Wails updater yet** (no `app.Updater.Init` in
`main.go`). Ask the owner whether to add the updater (GitHub releases,
signing key, CI changes, as Assets Toolbox has) or skip this item for now.

## Sample implementations to read

Paths are relative to `/home/dennis/Desktop/code`. Read these before writing
the matching item; copy the pattern, not Assets Toolbox or Tangerine names.

Assets Toolbox lives in `npm/assets-toolbox/apps/desktop/` (A below).
Tangerine lives in `fullstack/tangerine/apps/wails-desktop/` (T below).

### 1. `internal/` layout

- A `main.go`: the Wails setup stays here, readable top to bottom; only the
  headless servers moved out.
- A `internal/app/host.go`: package-level hosting functions (`NewHosted`,
  `HandlersOf`, `BindRuntime`, `BeforeClose`, `Shutdown`) that Wails does not
  bind.
- A `internal/headless/headless.go` and `headless_test.go`: the HTTP and MCP
  stdio servers moved out of `main.go`.
- A `internal/buildinfo/buildinfo.go`: app name and version, with
  `-X main.appVersion` still set on `main`.
- A `internal/app/app.go`: the `App` struct with commented, grouped fields.

### 2. liustack driver

- T `internal/store/store.go`: opening liustack with `vec.Option()` and DSN
  pragmas.
- T `internal/store/embeddings.go` and `internal/store/queries/embeddings.sql`:
  `vec_f32` and `vec_distance_cosine` queries to model `store/vectors.go` on.
- T `internal/store/store_test.go`: vector round-trip tests.
- Ignore T's goose and sqlc setup (`migrations/`, `sqlc.yaml`): Cravfted keeps
  its Drizzle runner and dbx.

### 3. EmbeddingGemma on LiteRT

- T `internal/embeddings/`:
  - `service.go`: the bound Wails service;
  - `model_manager.go` and `model_manager_test.go`: catalog, download, active
    model;
  - `runtime.go`, `litertlm.go`, `tflite.go`: the LiteRT runtime;
  - `embeddinggemma.go`, `sentencepiece.go`, `flatbuffer.go`: model, tokenizer
    and model-file parsing.
- T `main.go`: how the service is built, registered and shut down.
- T `internal/repoingest/embedder.go`, `embeddings_api.go`, `jobs.go`: feeding
  text into the embedder and storing vectors.
- T `internal/worker/worker.go` and `worker_test.go`: background jobs on
  liustack's `queue` package (its package comment still says Turso; that is
  out of date). Useful for the 04-03 re-index queue.
- T `frontend/src/routes/_app/embeddings/`: `index.tsx` and `-components/`
  (`ModelCatalogSection`, `EmbeddingsActivitySection`, `StoredVectorsSection`,
  `EmbeddingsSearchSection`) for the Settings → Embeddings page.
- T `frontend/src/routes/_app/-components/search/RepoSearchResults.tsx`:
  showing search results.

### 4. Tabs in `<Activity>`

- A `frontend/src/components/shell/KeepAliveTabs.tsx`: LRU of 5, `<Activity>`
  per tab, router freeze.
- A `frontend/src/components/shell/KeepAliveTabs.test.tsx`: the tests to port
  and mutation-test.
- A `frontend/src/components/AppShell.tsx`: where it wraps the outlet.
- A `frontend/src/lib/tabs.ts`: `tabKey`, the key each tab is tracked by.

### 5. App icon

- A `appicon.svg`: glyph on a rounded square background.
- A `scripts/generate-appicon.mjs`: SVG to `build/appicon.png`.

### 6. Updater window

- A `internal/updater/updater-window.html`: the window to copy; change
  `data-app-name` and `data-repo` on the root element.
- A `internal/updater/updater.go`: `BuiltinWindow` options (720×500,
  frameless).
- A `internal/updater/updater_dev.go` and `signed.go`: dev-build stub and
  signature checking.
- A `frontend/src/test/updater-window.test.ts`: tests for the window.
- `npm/assets-toolbox/.github/workflows/desktop-release.yml`: release signing
  and the public-key file in CI.

## References

- Assets Toolbox commits `bceff74` and `cf8d4d0`. The updater window and
  `app.go` comments are uncommitted at the time of writing.
- Embeddings plan: `docs/desktop/04-03-embeddings-and-search.md`.
