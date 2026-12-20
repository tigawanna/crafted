# 05 MCP: the user's library for outside agents (desktop)

Status: **tools and headless `cravfted mcp` built (2026-12-20, branch `feat/desktop-mcp`).** Goal: Claude
Code, Claude Desktop or any MCP client reads the user's library and saves
jobs and résumés on the user's own machine.

## Design (owner, 2026-12-20)

The page's assistant tools are tailored to the page (active résumé, diff
cards). An agent outside the app gets its own headless tools, in Go, against
the store. No window and no bridge to the WebView: the store opens at app
startup (`store.AppCollectionSpecs`), so the tools work before or without a
window. Drift from the page's tools is accepted.

- **Reads are generic.** `list_collections` (rows and field types),
  `query_collection` (filter / sort / page), `get_rows`, `semantic_search`
  (`embeddings.Service.Search`). Rows come back without vectors,
  `searchableText` or `aiApiKey`.
- **Writes are the wall.** Agents never get raw `Apply`. Every write tool
  builds events through one batch (`internal/mcpserver/batch.go`), which:
  - rejects unknown collections and fields, and fields the app owns (`id`
    on update, `userId`, timestamps, `searchableText`, embeddings);
  - fills those fields itself, as the page does (`searchableText` recipes
    in `rows.go` mirror `joinSearchable`);
  - validates every row against the JSON Schema of the page's own Zod row
    schema, defaults included;
  - checks references (`jobId`, `experienceId`, every id a résumé layout
    picks, and that each picked bullet belongs to its experience);
  - writes the whole call as one `store.Apply`, so a rejected call writes
    nothing.
- **Write tools:** `save_job`, `save_resume` (picks library items by id;
  new bullets, summary and skills are added, or reused by the page's `norm`
  key) and `write_rows` (insert / update / delete events, same checks).
  `settings` and the assistant's chat history are read-only.
- **Zod stays the source of truth.** `packages/app-db/scripts/row-json-schemas.ts`
  writes `internal/store/tables/row-schemas.json` (row schemas, local-only
  collections, `emptyResumeLayout()`, template ids); `task generate:schema`
  runs it. The row schemas have no `.refine` checks today; a new one would
  not reach Go and needs a hand-written check in the batch.
- **Server:** official Go SDK, Streamable HTTP on
  `http://127.0.0.1:47821/mcp` (`CRAVFTED_MCP_PORT`), a Wails service, off
  unless `CRAVFTED_MCP=1`. Loopback only, the SDK's DNS-rebinding check,
  any `Origin` header gets 403. Read tools are `readOnlyHint`; `write_rows`
  is `destructiveHint`, so clients ask before it runs.

## Headless: `cravfted mcp`

The same binary with the `mcp` argument serves the tools over stdio, with no
window, WebView or Wails app (`headless_mcp.go`, checked first in `main`).
It runs **forward or open** (`internal/mcpserver/stdio.go`):

- **App running with MCP on:** every JSON-RPC message is passed through to
  the app's HTTP endpoint. One writer, and the window sees changes live.
- **Otherwise:** it opens `local.db` itself with no sync transport (the app
  pushes the new events next time it syncs) and write compaction off (only
  the app knows which events it is mid-push, and compaction could fold one).
  Search by meaning loads the downloaded model on first use; the indexer
  never starts, so nothing downloads or runs in the background.

If the app is running with MCP off, the command opens the file alongside it.
SQLite keeps that safe (`BEGIN IMMEDIATE`, 5 s busy timeout). SQLite has no
cross-process change notifications, so the app polls the outbox every 10 s
for events it didn't write (`internal/store/external.go`) and replays them as
`store:changed`: the window and the embeddings indexer pick up the new rows
within 10 s, with no reload. A write updates the event log and the
materialized tables in one transaction, so there is nothing to rematerialize.

Connect a client:

- Claude Code: `claude mcp add cravfted -- /path/to/cravfted mcp`, or over
  HTTP while the app runs with `CRAVFTED_MCP=1`:
  `claude mcp add --transport http cravfted http://127.0.0.1:47821/mcp`.
- Claude Desktop: `{"command": "/path/to/cravfted", "args": ["mcp"]}`.

Checked: Go tests against a real store (garbage writes, atomicity,
references, résumé building, both stdio modes), and the built binary against
a real library, headless with no display and through the running app (reads,
semantic search, refused writes; no rows added).

## Open

1. **Owner of new rows.** Inserts get `userId` null, or `""` where the
   schema requires a string (`resume`). "Stamp owners before sync"
   ([start-from-here](start-from-here.md) queue) must treat `""` as no owner.
2. **Settings → MCP:** on/off, port, a per-install token, copy-ready client
   config. Until then the env vars above.
3. **Export:** a tool that writes a résumé's PDF or JSON to a path the user
   picks, or returns a deep link. Today `save_resume` returns the in-app
   route.
4. Deletes check only that the row exists; a deleted library item can stay
   listed in a résumé layout, as it can from the page.

## Decisions

| #   | Question                                                | Decision                                                                                                   |
| --- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| D14 | How are writes approved over MCP?                       | In the MCP client (2026-12-10). Write tools are annotated; elicitation diff and a YOLO mode are not built. |
| D15 | What does `cravfted mcp` do when the app isn't running? | Opens the library headless, no window or sync; forwards to the app when it runs (owner, 2026-12-20).       |
| D16 | Page tools over a bridge, or Go tools?                  | Go tools against the store, generic reads, schema-checked writes (owner, 2026-12-20).                      |

## Long-term roadmap

- **Web users:** a remote MCP server would live on our backend and reach the
  user's data through sync; a separate project, not planned.
