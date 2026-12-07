# Phase 4 — Local AI endpoints

Goal: with a flag on and a local model available, desktop résumé chat streams
from Go instead of Nest, with the same wire format, so the chat UI and browser
tools do not change.

## Why this is a transport swap

The AI tools already run in the browser against local collections
(`apps/web/src/features/agentic-tools/README.md`). Nest only builds the prompt,
calls the model through TanStack AI + OpenRouter, and streams SSE back. The
client executes tool calls and sends results on the next turn. So desktop
needs a Go server that speaks the same SSE chunk protocol — not a port of the
tools.

## Contract to match

| Nest route                                 | Desktop route (Go)                           |
| ------------------------------------------ | -------------------------------------------- |
| `POST /api/ai/event-sourced-resume-tailor` | `POST /local-ai/event-sourced-resume-tailor` |
| `POST /api/ai/dashboard-assistant`         | `POST /local-ai/dashboard-assistant`         |

- Request body: same as `ai-request.ts` (messages, tool definitions, active
  résumé id, routing). Record a few real requests as fixtures.
- Response: `text/event-stream` with TanStack AI's server-sent chunk types
  (text deltas, tool-call, done, error) as produced by
  `toServerSentEventsResponse` in `apps/nest/src/ai/ai-sse.ts`. Record real
  streams from Nest as golden files; the Go encoder must reproduce them.
- Compaction (`@tanstack/ai-compaction`) and system prompts: port the prompt
  text into a shared location (`@repo/isomorphic/agentic/`) so Go can embed the
  same strings at build time instead of copying them.

## Go side (`apps/desktop/ai/`)

- Serve the routes through the Wails asset server's custom handler
  (`AssetOptions.Middleware`) so they are same-origin with the WebView and
  never listen on a network port.
- Model access (decision D7), in order of preference:
  1. User-run OpenAI-compatible server (Ollama, LM Studio, llama.cpp server)
     at a configurable base URL. No model download or GPU code in our binary.
  2. Bundled inference (llama.cpp via cgo or a Go binding) — only if (1)
     proves too much friction for users. Adds model management, disk, and
     hardware checks.
- Translate OpenAI-compatible streaming deltas and tool calls into the TanStack
  AI chunk format. Reject models that do not support tool calling (check at
  setup with a probe request).
- Health: `GET /local-ai/status` → `{available, model, supportsTools}`.

## Frontend routing

- One function picks the base URL: desktop + flag + `status.available` →
  `/local-ai`; otherwise Nest `/api/ai`. Chat UI code does not branch.
- Flag: a `settings` collection field (`localAiEnabled`, `localAiBaseUrl`,
  `localAiModel`), surfaced in the existing `AiSettingsPanel`.
- Fallback to Nest when local is unavailable (decision D8). Nest keeps its
  premium/wallet checks; local calls skip them because no paid resource is used.

## Out of scope for v1

- Model download/management UI.
- Hardware detection.
- Local embeddings/ranking (`rank_library_for_job` stays as it is today).

## Exit gate

- Golden-stream test: Go output for recorded fixtures matches Nest's chunks.
- Manual: Ollama with a tool-capable model completes the `edit_resume`
  playbook end to end on desktop with the network off.
- Flag off or Ollama stopped → requests go to Nest and still work.
