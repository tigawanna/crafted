# 05 MCP: the app's AI tools for outside agents (desktop)

Status: **spike built (2026-12-20, branch `feat/desktop-mcp`)**; see
[Spike](#spike-2026-12-20). Goal: Claude Desktop, Claude
Code, or any MCP client can use the same tools the in-app assistants use
(read and change the user's library, jobs, résumés) on the user's own
machine.

Related: [04-01](04-01-local-ai-in-browser.md) (tools run in the page),
[04-02](04-02-ai-tools.md) (tool clean-up; do it first so MCP clients get the
lean set).

## Why desktop, and why a bridge

- The tools are client tools: TypeScript that runs in the page against the
  local TanStack DB (`apps/web/src/routes/_dashboard/-ai/-utils/local-*-tools.ts`).
  Rewriting them in Go would duplicate every tool, which phase 4 decided
  against.
- A page can't accept connections, so a browser tab can't be an MCP server.
  The desktop app can: Go listens, and the WebView runs the tools.
- So Go is a thin bridge. It speaks MCP; every call is forwarded to the
  WebView, which runs the existing tool code and sends the result back.

```
MCP client ──MCP──▶ Go (desktop) ──Wails event──▶ WebView: same client tool
           ◀───────              ◀──bound method──  (TanStack DB → Go store)
```

## Design

1. **Server in Go.** Use the official Go SDK
   (`github.com/modelcontextprotocol/go-sdk`; check the current release and
   its Streamable HTTP support when starting). Serve Streamable HTTP on
   `127.0.0.1` on a fixed default port, configurable.
2. **Stdio for clients that only launch commands.** The same binary gets a
   `mcp` subcommand (`cravfted mcp`) that speaks stdio and forwards to the
   running app over loopback HTTP. If the app isn't running it does not
   start it: every request gets a clear error asking the user to open the
   desktop app (D15).
3. **Tool catalog from the page.** At startup the frontend calls a bound Go
   method (`McpService.RegisterTools`) with name, description, JSON Schema and
   annotations for each exposed tool, generated from the isomorphic
   definitions. Go registers them on the MCP server. One source of truth; no
   schemas hand-written in Go.
4. **Calls.** Go emits a typed Wails event (`mcp:call` with `callId`, name,
   args). A frontend listener validates args with the tool's input schema,
   runs the client tool, and replies via `McpService.ResolveCall(callId,
   result | error)`. Go waits with a timeout and a cancel on client
   disconnect.
5. **Which tools.** Start with the collection pair (`query_collection`,
   `mutate_collection`) and read views from 04-02, then domain tools. Tools
   that depend on the page ("the active résumé") take an explicit `resumeId`
   over MCP.
6. **Approvals (D14).** The approval prompt lives in the MCP client, not
   in our app. A setting picks the mode:
   - **Ask (default):** read tools are annotated `readOnlyHint: true`;
     writes are annotated `destructiveHint: true`, so clients such as Claude
     Code and Claude Desktop ask the user before each call, in their own UI.
     Where the client supports MCP elicitation, a write also sends a short
     text diff of the change (the same field-by-field preview as the in-app
     card) and waits for the user to confirm.
   - **YOLO:** writes run without our elicitation. The client's own
     permission settings still apply; that is the user's choice there.
   - The in-app diff card is not used for MCP calls.
7. **Safety.**
   - Loopback only. A per-install bearer token, shown in Settings → MCP with
     copy-ready client config.
   - Reject requests with a browser `Origin` header (DNS-rebinding
     protection).
   - Settings switch: off by default; then read-only, or read and write
     (with Ask or YOLO for writes).
   - Log each call (tool, time, result size) in the local app log.
8. **Settings → MCP page.** On/off, mode, port, token (regenerate), and
   snippets for Claude Desktop (`cravfted mcp` stdio) and Claude Code
   (`claude mcp add --transport http …`).

## Spike (2026-12-20)

- `internal/mcpserver`: official Go SDK v1.9.1, Streamable HTTP on
  `http://127.0.0.1:47821/mcp` (`CRAVFTED_MCP_PORT`), started and stopped
  as a Wails service. Off unless `CRAVFTED_MCP=1`.
- One read-only tool in Go, `library_counts` (rows per collection, via
  `store.Count` and the unbound `store.CollectionNames`). Before the page
  opens the store it answers "open the CraVfted desktop window first".
- Safety so far: loopback only, the SDK's DNS-rebinding check, and any
  request with an `Origin` header gets 403. No token yet (step 4).
- Checked against a real library with curl (initialize → tools/call), and
  in `handler_test.go` with the SDK's client over httptest.
- Try it from Claude Code: start the app with `CRAVFTED_MCP=1`, then
  `claude mcp add --transport http cravfted http://127.0.0.1:47821/mcp`.
- Not done from step 1: the `cravfted mcp` stdio command for Claude Desktop.

## Order of work

1. Spike: Go SDK server with one hard-coded tool, called from Claude Code
   over HTTP and from Claude Desktop over the stdio subcommand.
2. Bridge: `RegisterTools` / `mcp:call` / `ResolveCall` with
   `query_collection` running in the WebView. Regenerate bindings.
3. Expose the 04-02 tool set; explicit `resumeId` where needed.
4. Ask / YOLO modes (annotations, then elicitation); "open the desktop app"
   error in the stdio command; Settings → MCP; token and origin checks.
5. Tests: Go unit tests for the bridge (timeouts, cancel, unknown tool);
   a frontend test for the call listener; one manual run from Claude Code.

## Decisions (owner, 2026-12-10)

| #   | Question                                                | Decision                                                                                                    |
| --- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| D14 | How are writes approved over MCP?                       | In the MCP client. Two modes: Ask (default: client prompt, plus elicitation diff where supported) and YOLO. |
| D15 | What does `cravfted mcp` do when the app isn't running? | Return a message asking the user to open the CraVfted desktop app. No hidden launch.                        |

## Long-term roadmap

- **Web users:** a remote MCP server would have to live on our backend and
  reach the user's data through sync, so it is a separate project. Not
  planned now.

## Exit gate

- Claude Code and Claude Desktop list the tools and complete: find a job,
  read a résumé, and update an application answer after approving it in the
  client (Ask mode) and without a prompt (YOLO).
- With the app closed, `cravfted mcp` answers with the "open the desktop
  app" message.
- MCP off by default; token and origin checks covered by tests.
