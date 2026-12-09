# Phase 4 — Desktop AI

Goal: desktop runs its AI in Go. The user picks a model connection
(OpenRouter, Claude, any OpenAI-compatible server, or a local one) and
switches between them in Settings → AI. Chat streams from Go with the same
wire format the Nest endpoint uses, so the chat UI and browser tools don't
change. Embeddings power the dashboard search bar and a search tool for
agents; this phase lays their groundwork only.

## Order of work

1. **Spike** `tanstack-ai-go` (go / no-go, one session).
2. **Chat through Go** with provider switching — the core of the phase.
3. **Embeddings groundwork** — interfaces and one working path, not the

   full feature.
4. **Desktop agent tools** — a vector search tool, once embeddings exist.

## 1. Spike: `tanstack-ai-go`

The owner wants the Go AI layer on
[`github.com/alexandrevilain/tanstack-ai-go`](https://github.com/alexandrevilain/tanstack-ai-go)
(community, Apache-2.0). State as read on 2026-12-09: 4 stars, no tagged
release, 17 commits. It streams the AG-UI protocol over SSE (`NewHandler`),
runs an agent loop with tools (`WithTools`, `Tool{Name, Description, InputSchema, Execute}`; no `Execute` = the client runs the tool), and ships
an OpenAI provider only (`openai/`). New providers implement the `Provider`
interface in `provider.go`. No embeddings.

Answer these before building on it:

- [ ] **Wire format.** Does its AG-UI stream drive the TanStack AI client the
  ```
  web chat uses, unchanged? Record a Nest stream
  (`toServerSentEventsResponse` in `apps/nest/src/ai/ai-sse.ts`) and a
  `tanstack-ai-go` stream for the same prompt; compare chunk by chunk.
  ```
- [ ] **Client-run tools.** The résumé tools run in the browser
  ```
  (`apps/web/src/features/agentic-tools/README.md`). Confirm a tool with
  no `Execute` round-trips: model asks, browser runs it, result comes
  back on the next turn.
  ```
- [ ] **Custom base URL.** Can its OpenAI provider take a base URL? That one
  ```
  option covers Ollama, LM Studio, llama.cpp and OpenRouter.
  ```
- [ ] **Pin and vendor risk.** Pin a commit in `go.mod`. If it stalls,
  ```
  we fork it or contribute providers upstream.
  ```

No-go fallback: keep the original plan — a small Go SSE encoder that
reproduces Nest's chunks from golden files, over plain HTTP clients per
provider.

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
([store README](../../apps/desktop/store/README.md)). Nothing produces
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
