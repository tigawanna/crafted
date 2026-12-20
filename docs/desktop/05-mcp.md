# 05 MCP: the user's library for outside agents (desktop)

Status: **tools built (2026-12-20, branch `feat/desktop-mcp`).** Goal: Claude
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

Try it: start the app with `CRAVFTED_MCP=1`, then
`claude mcp add --transport http cravfted http://127.0.0.1:47821/mcp`.

Checked: 64 Go tests against a real store (garbage writes, atomicity,
references, résumé building) and a run against a real library with curl
(reads, semantic search, refused writes; no rows added).

## Open

1. **Owner of new rows.** Inserts get `userId` null, or `""` where the
   schema requires a string (`resume`). "Stamp owners before sync"
   ([start-from-here](start-from-here.md) queue) must treat `""` as no owner.
2. **Headless `cravfted mcp` (stdio)** for Claude Desktop and for when the
   app is closed. First check whether two processes may write the same
   `local.db` (event-sourced-go engine); if not, forward to the running app
   and open the file only when it is closed. Supersedes D15 once decided.
3. **Settings → MCP:** on/off, port, a per-install token, copy-ready client
   config. Until then the env vars above.
4. **Export:** a tool that writes a résumé's PDF or JSON to a path the user
   picks, or returns a deep link. Today `save_resume` returns the in-app
   route.
5. Deletes check only that the row exists; a deleted library item can stay
   listed in a résumé layout, as it can from the page.

## Decisions

| #   | Question                                                | Decision                                                                                                    |
| --- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| D14 | How are writes approved over MCP?                       | In the MCP client (2026-12-10). Write tools are annotated; elicitation diff and a YOLO mode are not built.  |
| D15 | What does `cravfted mcp` do when the app isn't running? | 2026-12-10: ask the user to open the app. Under review (Open #2): the owner wants tools that work headless. |
| D16 | Page tools over a bridge, or Go tools?                  | Go tools against the store, generic reads, schema-checked writes (owner, 2026-12-20).                       |

## Long-term roadmap

- **Web users:** a remote MCP server would live on our backend and reach the
  user's data through sync; a separate project, not planned.
