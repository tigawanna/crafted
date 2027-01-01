# Desktop app

How the Wails desktop app (`apps/desktop`) is put together, and the decisions
behind it. Running it: [`apps/desktop/README.md`](../apps/desktop/README.md).
Installing and releasing: [`apps/desktop/docs/install.md`](../apps/desktop/docs/install.md).
Open work: [next steps](next-steps.md).

The app is a Go + Wails v3 shell (module `github.com/tigawanna/crafted/apps/desktop`)
around a React frontend (`apps/desktop/frontend`, package `@repo/desktop`). It
signs in to the same CraVfted account as the web app, keeps the library in a
local SQLite file that works with no network, syncs through our server when signed in,
and runs the same AI assistants as the web app.

## Sign-in (`internal/auth`)

Firebase cannot redirect to a desktop app, so our server runs a small PKCE handoff
(`apps/go-api/internal/handoff/`, contract in
`packages/isomorphic/src/auth/desktop-handoff.ts`):

1. The app opens the system browser at the web page `/auth/desktop` with a PKCE
   challenge and a callback (`cravfted://`, `cravfted-dev://` outside
   production, or an RFC 8252 loopback URL as fallback).
2. The signed-in web page asks the server for a one-time code (`POST
   /api/auth/desktop/code`, Firebase-authenticated) and hands it to the callback.
3. The app redeems code + verifier (`POST /api/auth/desktop/token`, public at
   the Gateway) for a Firebase custom token, exchanges it for Firebase ID and
   refresh tokens, and keeps the refresh token in the OS keychain.

From then on the app sends its Firebase ID token as `Bearer`, like the web app.
The server signs custom tokens as a service account in the Firebase project,
which needs a [one-time setup](firebase.md#letting-the-server-act-in-firebase-once).
Wails single-instance mode delivers the deep link to the running app. Desktop
is free locally; sync keeps the server's entitlement checks.

## Shared UI and data contract

Every dashboard page, the résumé editor and the AI UI live in `packages/ui` and
read data through `useAppDb()` (`packages/app-db`). Web, desktop and Storybook
differ only in the `AppDb` they hand to `AppDbProvider` and in host slots.
Nothing under `packages/` imports `@/web/*`; `pnpm lint` enforces it. Desktop
mounts the same routes and search schemas as web (each host owns its router).

## Local store (`internal/store`)

Data flow and file map: [`internal/store/README.md`](../apps/desktop/internal/store/README.md).

- One SQLite file, `$XDG_DATA_HOME/CraVfted/local.db`, opened with
  [liustack/sqlite](https://github.com/liustack/sqlite) (pure Go, `ext/vec`
  vector functions) and run by [`event-sourced-go`](https://github.com/tigawanna/locally-first)
  (`packages/event-sourced-go`, published), which is wire-compatible with
  `event-sourced-collection` and `/api/sync/events`.
- Collections are typed SQL tables generated from the Drizzle schema
  (`packages/db/src/sqlite/desktop.ts`) by `wails3 task generate:schema`.
  `settings` stays a JSON table. Foreign keys are off: the event log is the
  integrity authority.
- The frontend reaches it through generated Wails bindings: TanStack DB
  collections hydrate through `Query`, apply `store:changed` events, and send
  each transaction as one `Apply` batch
  (`frontend/src/data-access-layer/app-db/go/`). Rows are validated with the
  same Zod schemas as web. In a plain browser (`pnpm desktop:ui`) a seeded
  memory database stands in.
- Sync runs on 15-minute UTC slots (:00/:15/:30/:45, 0–30 s jitter), the same
  schedule as web, so the server wakes once per slot. App start, sign-in and "Sync
  now" sync at once. A preflight (`GET /api/sync/access`) runs once per slot;
  a refused user sends nothing. A custom sync server can be set in Settings.
- Local JSON backup and restore use the same file format as web.
- Row owners: new rows get the signed-in Firebase uid as `userId`, the same
  value web uses (`DesktopDbProvider` passes it to `AppDbProvider`). Rows
  written while signed out, and MCP inserts, keep `userId` null (or `""` where
  the schema needs a string); right before a push the Go transport stamps the
  signed-in uid on those events (`internal/store/owner.go`). Only the wire copy
  changes, not the local row. Signed-out users can create and clone résumés
  here (`ownerlessResumes` on `AppDbProvider`); web still asks them to sign in,
  because it has no such stamping. The server takes the owner of `sync_event` from the
  verified token, never from the payload.

## AI

The assistants run in the WebView exactly as on web: `packages/ai-chat` runs
TanStack `chat()` in the page with the user's OpenRouter key from the local
`settings` row. There is no Go chat code. Desktop mirrors the AI pages (cover
letters, application answers, assistant skills) and installs an
`AppSettingsProvider` so the Settings page assistant can read app status and
run maintenance.

## Embeddings and search (`internal/embeddings`)

- **Runtime:** LiteRT through `vladimirvivien/litert-go` (purego, no cgo); the
  library downloads on first use. **Models:** EmbeddingGemma 2 `.litertlm`
  bundles (270M, 440M, 740M) that share one text tower, so switching models
  keeps the index. Active choice in `$XDG_CONFIG_HOME/CraVfted/embeddings.json`.
- **Shared models folder:** `os.UserCacheDir()/litert-models`, the same for
  every app that follows the layout (Tangerine too), so a model downloads once.
  Bundles at the top, extracted `.tflite` files in a folder named after the
  bundle, and `apps/<App>.json` records each app's active model. Writes go
  through a `.part` file and an atomic rename; deleting warns which other apps
  use the model. This layout is a contract with Tangerine: change both together.
- **Vectors:** 256 dims (Matryoshka), in `store_embedding_chunks`; long rows
  are split into overlapping chunks and ranked by their closest chunk.
  `store_embedding_state` records model and content hash, so only changed rows
  re-embed. `Dims`, `DocFormat` and the `MaxDistance` cut-off (0.45) match
  Tangerine; change them in both apps.
- **Indexer:** one goroutine; runs on change (debounced 2 s), every 14 days,
  on Re-index, and after a model switch. Background passes rest between embeds
  (cool-down, on by default; longer when the CPU runs hot); manual passes run
  flat out. Stop, Pause (15 min to 4 h, then a catch-up pass) and an on/off
  switch live on the Embeddings page and in the status bar. LiteRT gets a
  quarter of the logical CPUs as threads (1–4, `CRAVFTED_EMBEDDING_THREADS`
  overrides).
- **Measured** (2026-12-17, i5-8365U, 270M model; `threads_bench_test.go`,
  `load_bench_test.go`): any unpaced pass, even on one core, held the CPU at
  its 98–99 °C limit; pacing cooled it by about 20 °C. 2 threads ran 1.7×
  faster for 14 % more CPU per row, 4 threads 2.75× for 40 % more. Concurrent
  callers gain nothing: the runtime serialises them. A query embeds in about
  0.6 s, using the shortest encoder signature (128/256/512 tokens) the text
  fits.
- **Search:** the Ctrl+K palette shows keyword hits from the `AppDb` at once,
  then fuses semantic hits by reciprocal rank. Hits open a detail route or a
  list with `open=<id>`. The assistant's `semantic_search` tool uses the same
  `Service.Search`.

## MCP (`internal/mcpserver`)

Outside agents (Claude Code, Claude Desktop, any MCP client) get Go tools
against the store. The tools need no window and no bridge to the WebView; when
the app is open, the window follows along.

- **Reads are generic:** `list_collections`, `query_collection`, `get_rows`,
  `semantic_search`. Rows come back without vectors, `searchableText` or
  `aiApiKey`.
- **Writes are the wall:** `save_job`, `save_resume`, `write_rows`. Every write
  builds events through one batch that rejects unknown or app-owned fields,
  fills app-owned fields as the page does, validates rows against the JSON
  Schema of the page's Zod row schemas (`row-schemas.json`, generated), checks
  references, and writes the whole call as one `Apply`. A rejected call writes
  nothing. A new Zod `.refine` does not reach Go and needs a hand-written check.
- **Transports:** Streamable HTTP on `127.0.0.1:47821/mcp` while the app is open
  (loopback only, any `Origin` gets 403), and `cravfted mcp` over stdio. HTTP is
  on by default; Settings → Agents turns it off (`mcp.json` in the config
  folder), and `CRAVFTED_MCP=1` / `0` overrides that. `CRAVFTED_MCP_PORT`
  changes the port. There is no token yet, so any program on the computer can
  connect.
- **The stdio command decides per call:** the app when it is open, else
  `local.db` itself with no sync and no compaction. The user can open or close
  the app in the middle of an agent's session. A call already sent to the app
  is never run again, since it may have written.
- With HTTP off or its port taken, the app finds another process's events by
  polling the outbox every second (`store/external.go`).
- **Following an agent:** after each tool call the app emits `agent:activity`
  (who, which rows, which wording; `mcpserver/activity.go`). The page
  (`modules/agents`) shows it in the status bar, opens the page that shows the
  change and highlights the wording in the preview. It never moves someone who
  is typing, and stops when they go elsewhere. Agents call `finish_work` when
  done; a minute without calls counts as stopped.
- **Open forms** merge edits from elsewhere into their draft
  (`resume-editor-forms/synced-draft` in `@repo/ui`), field by field. When both
  sides changed one field, the user's text stays, with a button to take the
  other version. A new autosaving form must do the same, or it writes its old
  copy over the agent's edit.
- Connect: `claude mcp add cravfted -- /path/to/cravfted mcp`, or
  `claude mcp add --transport http cravfted http://127.0.0.1:47821/mcp`.

## Performance and telemetry (`internal/telemetry`)

Local only; nothing leaves the machine.

- A sampler reads CPU and memory of the Go process and its WebView children
  every 2 s (PSS on Linux), folds each minute into a row, and records spikes
  with the activities open at the time (index passes, searches, Sync now,
  assistant runs). An unclean exit is recorded on the next launch.
- Agent runs are traced by the `packages/ai-chat` trace middleware: tool calls
  with arguments, results, errors and durations.
- Storage: `$XDG_STATE_HOME/CraVfted/telemetry.db` and
  `agent-runs/YYYY-MM-DD.jsonl`; settings in
  `$XDG_CONFIG_HOME/CraVfted/telemetry.json`. Retention 7 days. Settings →
  Performance shows live, history, spikes and assistant tool stats, and has the
  off switch.

```bash
sqlite3 ~/.local/state/CraVfted/telemetry.db "SELECT tool, COUNT(*), SUM(ok = 0), AVG(duration_ms) FROM agent_tool_calls GROUP BY tool ORDER BY 3 DESC"
```

## Updates and releases

Release builds check `releases/latest` on launch and every 6 hours
(`internal/updater`) and swap in the new build through the Wails updater.
`.github/workflows/desktop-release.yml` builds Linux (binary and `.deb`),
Windows and macOS for a `desktop-v*` tag on `main`. Updates are only
checksum-verified until a signing key is committed
(`internal/updater/updater-public-key.txt` is empty today); see install.md.

## Decisions

| #   | Decision                                                                                                                                                                                        |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Callback `cravfted://` (`cravfted-dev://` outside production), RFC 8252 loopback as fallback in every environment.                                                                              |
| D2  | Session: server-minted Firebase custom token via the PKCE handoff. No second auth runtime.                                                                                                      |
| D4  | Desktop is free locally; sync and anything server-side keep the entitlement checks.                                                                                                             |
| D5a | SQLite driver is liustack (2026-12-15), replacing Turso: same vector functions, background `queue` package, Linux release 41 → 27 MB. No sqlc, no goose: dbx plus the Drizzle migration runner. |
| D6  | No import of a browser (OPFS) database: pull from managed sync instead.                                                                                                                         |
| D9  | No Go AI library: chat runs in the page on web and desktop (2026-12-10). The server has no AI routes.                                                                                           |
| D11 | Sync every 15 minutes on UTC slots with 0–30 s jitter, in both sync packages.                                                                                                                   |
| D13 | Embeddings run in Go next to the store, on LiteRT with EmbeddingGemma 2 (not ONNX Runtime). Derived data stays local and never syncs.                                                           |
| D14 | MCP writes are approved in the MCP client: write tools carry `destructiveHint` / `readOnlyHint` annotations.                                                                                    |
| D15 | `cravfted mcp` opens the library headless when the app isn't running and forwards to the app when it is, per call.                                                                              |
| D16 | MCP uses Go tools against the store (generic reads, schema-checked writes), not the page's tools over a bridge.                                                                                 |
| —   | Generic store accessor (`Query` / `Count` / `Get`) for collection-agnostic code; feature reads are named dbx functions over generated structs; writes always go through `Apply`.                |
| —   | Zod stays the source of truth on the TypeScript side; Go structs and row JSON Schemas are generated from it, never the reverse.                                                                 |
