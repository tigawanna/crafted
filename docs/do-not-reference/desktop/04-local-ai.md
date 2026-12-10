> **DO NOT REFERENCE — ARCHIVED (2026-12-10).** The Go chat plan was replaced
> by [04-01 — AI in the browser and the WebView](../../desktop/04-01-local-ai-in-browser.md).
> Kept only as the record of the `tanstack-ai-go` and WebView spikes. Do not
> follow its Go chat, provider, keychain or architecture sections.

# Phase 4 — Desktop AI (demoted)

> **Demoted (2026-12-10).** Phase 4 now follows
> [04-01 — AI in the browser and the WebView](../../desktop/04-01-local-ai-in-browser.md):
> the TanStack chat loop runs in the page on web and desktop, with no Go in
> the chat path. This file stays for the `tanstack-ai-go` spike record and the
> follow-up WebView spike. Its Go chat, Go provider and keychain sections are
> not being built. Embeddings (§3, §4) wait on decision D13 in 04-01.

Goal: desktop runs its AI in Go. The user picks a model connection
(OpenRouter, Claude, any OpenAI-compatible server, or a local one) and
switches between them in Settings → AI. Chat streams from Go with the same
wire format the Nest endpoint uses, so the chat UI and browser tools don't
change. Embeddings power the dashboard search bar and a search tool for
agents; this phase lays their groundwork only.

## Order of work

1. ~~**Spike** `tanstack-ai-go`~~ — no-go (2026-12-10); own encoder.
2. **Chat through Go** with provider switching — the core of the phase.
3. **Embeddings groundwork** — interfaces and one working path, not the

   full feature.

4. **Desktop agent tools** — a vector search tool, once embeddings exist.

## 1. Spike: `tanstack-ai-go` — no-go (2026-12-10)

Ran `v0.0.1` (first tag; still 4 stars) with a fake provider behind its
`NewHandler`, and drove it with the installed `@tanstack/ai-client` 1.0.0
`ChatClient` (`fetchServerSentEvents` + one client tool), the same client the
web chat uses. Findings:

| Question         | Result                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wire format      | **Fails.** `TOOL_CALL_START` / `TOOL_CALL_END` carry `toolName`; the client reads `toolCallName`, so tool parts have no name. The stream ends with `data: [DONE]`, which the client `JSON.parse`s and errors on. `RUN_ERROR` has only a nested `error`, not the top-level `message`.                                                                                                     |
| Request body     | **Fails.** `DefaultRequestDecoder` disallows unknown fields and expects `{messages, data}`; the client posts AG-UI `RunAgentInput` (`threadId`, `runId`, `state`, `tools`, `context`, `forwardedProps`) → 400. Its `Message` reads only `parts`; the client sends `content`, `toolCalls`, and `{role: "tool", toolCallId}` entries, so user text and tool results reach the model empty. |
| Client-run tools | **Fails by design.** The model only sees tools registered on the `Agent`; a registered tool with no `Execute` is "run" server-side and answers `tool has no server-side execute function`. Not registering it hides it from the model. Our résumé tools all run in the browser.                                                                                                          |
| Custom base URL  | Works: `openai.NewProvider(option.WithBaseURL(...))`.                                                                                                                                                                                                                                                                                                                                    |

With a response shim (rename the field, drop `[DONE]`) the browser tool ran
and the client posted the continuation, which shows the client side is
forgiving; the server side still can't read the history or hand tools to the
browser without rewriting its agent loop and message model. That is most of
the library, so D9 takes the fallback.

**Decision (D9):** our own Go AG-UI encoder in `apps/desktop/ai/`. Event
structs follow `@tanstack/ai`'s `StreamChunk` field names; the request decoder
reads `RunAgentInput` as the client sends it; providers are plain SDK clients
(`openai-go` with a base URL for OpenRouter / OpenAI-compatible,
`anthropic-sdk-go` for Claude). The model loop does not execute client tools:
a tool call ends the run with `finishReason: "tool_calls"` and the browser
continues, as with Nest.

### Follow-up spike: TanStack `chat()` in the WebView (2026-12-10)

Bundled Nest's resume chat setup (`createOpenRouterText` with retries,
`buildEventSourcedSystemPrompt`, all 31 `chatToolDefinitions`,
`lazyToolsConfig`, `withCompaction`, `maxIterations(16)`) with esbuild
`--platform=browser`: no Node built-ins anywhere in the chain (3.3 MB
unminified). Ran it in headless Chromium behind the web's `ChatClient` via the
in-process `stream()` adapter, against a mock OpenRouter. Full loop worked:
tool call → `get_playbook` ran in the page → result back to the model → final
text; tool input validation errors also round-trip as on Nest. The adapter
takes `serverURL` (not `baseURL`) to point at another host. A request to the
real `openrouter.ai` from the page got through CORS. Not tested here:
Anthropic in the browser (needs the `anthropic-dangerous-direct-browser-access`
header) and Ollama (needs `OLLAMA_ORIGINS` to allow the WebView origin).

Implication: desktop runs the same chat code as Nest in the WebView instead
of porting it to Go. Adopted: see [04-01](../../desktop/04-01-local-ai-in-browser.md).

## 2. Chat through Go

### Contract to match

| Nest route                                 | Desktop route (Go)                           |
| ------------------------------------------ | -------------------------------------------- |
| `POST /api/ai/event-sourced-resume-tailor` | `POST /local-ai/event-sourced-resume-tailor` |
| `POST /api/ai/dashboard-assistant`         | `POST /local-ai/dashboard-assistant`         |

- Request body: same as `apps/nest/src/ai/ai-request.ts` (messages, tool definitions, active
  résumé id, routing). Record a few real requests as fixtures.
- Response: whatever the spike proved the web client accepts; golden-stream
  tests against recorded Nest output either way.
- System prompts: move the prompt text to `@repo/isomorphic/agentic/` so Go
  embeds the same strings at build time instead of copying them.

### Go side (`apps/desktop/ai/`)

- Serve the routes through the Wails asset server's middleware
  (`AssetOptions.Middleware`): same-origin with the WebView, no network port.
- `GET /local-ai/status` → `{available, provider, model, supportsTools}`.
- Reject models without tool calling (probe request at setup).

### Model connections (provider switching) (Those should be implemented on web too)

| Connection        | What it is                                                         | Go provider                        |
| ----------------- | ------------------------------------------------------------------ | ---------------------------------- |
| OpenRouter        | What Nest uses today; many models, one key                         | OpenAI-compatible + OpenRouter URL |
| Claude            | Anthropic's Messages API directly (Claude-specific features)       | new `Provider` (Anthropic)         |
| OpenAI-compatible | Any server speaking the OpenAI API: OpenAI, Ollama, LM Studio, ... | OpenAI provider + base URL         |

- One active connection at a time, chosen in Settings → AI
  (`AiSettingsPanel`). Saved connections can be switched without re-entering
  keys.
- **Keys live in the OS keychain via Go**, the same store the desktop
  session uses — never in the `settings` collection or the event log.
  Settings holds only the connection id, base URL and model name.
- Frontend routing: one function picks the base URL. Desktop with a working
  connection → `/local-ai`; otherwise Nest `/api/ai` (decision D8). Chat UI
  code doesn't branch. Nest keeps its premium/wallet checks; own-key calls
  skip them because no paid CraVfted resource is used.

## 3. Embeddings groundwork

Already built (phase 3): `store.PutEmbedding` / `store.Similar` on Turso
vectors, local-only table, orphan pruning, bindings generated
([store README](../../../apps/desktop/store/README.md)). Nothing produces
embeddings yet.

Groundwork for this phase — enough that the search bar can be finished later
without redesign:

- [ ] `Embedder` **interface in Go** (`apps/desktop/ai/embed/`):
  ```
  `Embed(ctx, texts []string) ([][]float32, error)` plus `Model()` and
  `Dims()`. Two implementations planned:
  ```
  - **Local:** ONNX Runtime running a Gemma embedding model. The brief said
    "Gemma 2"; Google's embedding model in that family is EmbeddingGemma —
    confirm which. Check whether the Go ONNX Runtime binding needs cgo
    (the app is cgo-free today; a cgo dependency changes cross-compiling).
    Model files are downloaded on first use, not shipped in the binary.
  - **Remote:** a connected provider's embeddings endpoint (OpenAI-compatible
    `/v1/embeddings`). Anthropic has no embeddings API, so a Claude
    connection can't serve this; the user picks an embedding connection
    separately. `tanstack-ai-go` has no embeddings either, so this is a
    plain HTTP client (or an upstream contribution).
- [ ] **Model id per vector.** Add an `embedding_model` column next to
  ```
  `dims` in `store_embeddings`, so switching models never mixes vectors
  from two models that happen to share a length.
  ```
- [ ] **Row → text** per collection (résumé summary, skills, jobs...): one
  ```
  function per collection, shared with the agent tool.
  ```
- [ ] **Indexer:** on `store:changed`, re-embed changed rows in the
  ```
  background (debounced, batched); a "rebuild index" action for model
  switches.
  ```

Later, not this phase: the dashboard search bar itself. On desktop it calls
`Similar` across collections and merges results; web keeps text search.

## 4. Desktop agent tools

With embeddings in place, give agents a `semantic_search` tool backed by
`Similar` (query text → embed → nearest rows across collections), so they
find relevant rows in one call instead of trying filter combinations.
Decide at build time whether it runs in Go (a `tanstack-ai-go` tool with
`Execute`) or in the browser like the other tools, calling the `Similar`
binding. Browser keeps one tool runtime; Go avoids a round trip.

## Out of scope for this phase

- Model download/management UI beyond the embedding model's first-use download.
- Hardware detection, bundled chat inference (llama.cpp).
- The finished search bar (groundwork only, above).

## Exit gate

- Golden-stream test: Go output for recorded fixtures matches what the web
  chat client accepts.
- Manual: with each connection type (OpenRouter, Claude, Ollama), the
  `edit_resume` playbook completes end to end on desktop; Ollama does it
  with the network off.
- Switching connections in Settings → AI takes effect on the next message;
  keys survive a restart and never appear in the database file.
- No working connection → requests go to Nest and still work.
