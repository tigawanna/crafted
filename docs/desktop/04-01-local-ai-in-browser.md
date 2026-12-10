# Phase 4.1 — AI in the browser and the WebView

**Active plan for phase 4** (2026-12-10). Replaces the Go chat plan, archived at [do-not-reference/desktop/04-local-ai](../do-not-reference/desktop/04-local-ai.md) (spike record only).

Goal: one AI implementation that runs the same way on web and desktop. The
TanStack `chat()` loop Nest runs today moves into a shared package; web and
desktop call it from the page, desktop inside the Wails WebView. No Go in the
chat path. The chat UI, client tools and wire format stay the same because they
are the same code.

## Why this works (proven 2026-12-10)

- Nest's résumé chat setup (`createOpenRouterText` with retries, the system
  prompt, all 31 `chatToolDefinitions`, `lazyToolsConfig`, `withCompaction`,
  `maxIterations(16)`) bundles with esbuild `--platform=browser`: no Node
  built-ins in the chain.
- In headless Chromium, the web's `ChatClient` drove it through the in-process
  `stream()` adapter: tool call → client tool ran in the page → result back to
  the model → final answer. Input validation errors round-trip as on Nest.
  Details: [archived 04 → follow-up spike](../do-not-reference/desktop/04-local-ai.md#follow-up-spike-tanstack-chat-in-the-webview-2026-12-10).
- Nest never holds a model key: `buildTextAdapter` uses the `apiKey` the
  browser sends in `forwardedProps`. Running in the page drops a hop; the key
  no longer passes through our servers.

## Order of work

### 1. Shared runner package (`packages/ai-chat`, `@repo/ai-chat`)

**Done 2026-12-10.** `packages/ai-chat` holds the loop (`runAgentChat`), the
route builders (`resumeAgentInput`, `dashboardAgentInput`) and runners
(`runResumeChat`, `runDashboardChat`), and the OpenRouter adapter. Nest's
`AgentChatService` is a thin seam that adds its `Logger`; the résumé and
dashboard services call the builders, so the controller and the e2e seam are
unchanged. The adapter and agent specs moved into the package with the same
assertions. Verified: package tests (incl. the browser-bundle guard, shown to
fail on an injected `node:fs` import), Nest unit tests (69), AI e2e on PGBoxDB
(19), `nest build` + loading the compiled service under plain Node, lint and
workspace type checks. The Dockerfile copies the package like isomorphic; the
image build itself was not run.

### 2. Local connection in the page

**Done 2026-12-10, and now the only mode on web.** `@repo/ai-chat/client/local-connections`
has `localResumeConnection` / `localDashboardConnection` (`stream()` +
`chatParamsFromRequestBody`, same parsing as the Nest controller).
`apps/web/src/services/ai/chat-connections.ts` returns them for both hooks.
A test drives `ChatClient` through the local connection against a stubbed
OpenRouter (tool round trip), and a manual run with a real key worked (direct
to `openrouter.ai`, CORS allowed, tool loop and caching intact). The web build
splits the runners and the OpenRouter SDK (~950 kB) into chunks loaded on the
first chat.

D12 was decided the same day: web runs AI in the page too. The
`VITE_AI_RUNTIME` flag, the hosted-AI sign-in gate (`HostedAiSignIn`,
`hosted-ai-access.ts`, `VITE_AI_ALLOW_ANONYMOUS`) and the Nest SSE helper
(`services/nest/ai-sse.ts`) are gone. Only sync calls our backend. The
OpenRouter balance chip stays: it reads the user's own OpenRouter account.
Résumé credits (`resume-credit-guard.ts`) still meter résumé creation; they
are not an AI check. Nest's AI module is now unused by web and can be removed
in a follow-up.

TanStack's docs place `chat()` on a server and document BYOK as browser
keyring → `x-byok-*` header → server relay; running `chat()` in the page is
not a documented mode, it works because the packages are fetch-based (see the
spike). Watch for regressions on TanStack upgrades; the browser-bundle guard
and the local-connection test catch the obvious ones.

### 3. Move the AI UI and client tools into shared packages

The biggest step: about 109 files / 13k lines live in `apps/web` today
(`features/agentic-tools/`, `routes/_dashboard/-ai/`,
`resumes/$resumeId/-components/ResumeAiTab/`). Same method as phase 2:

- Client tools and `LocalToolContext` → `@repo/app-db` (they read and write
  through `AppDb`; replace the 14 imports of
  `@/data-access-layer/event-sourced/collection` and the job-row helpers).
- Chat UI (résumé AI tab, dashboard assistant, prompt area, model picker) →
  `packages/ui`; web-only pieces (credits dialog, Nest errors) stay in
  `apps/web` behind props.
- Chat persistence (`event-sourced-chat-persistence`) writes the
  `resumeAiChat` / `resumeAiConversation` / `resumeAiMessage` collections,
  which desktop already stores in Go — move it with the hooks.
- Keep the boundary check green: no `@/web` imports under `packages/`.

### 4. More model providers — long-term roadmap, not shipping now

**Deferred (owner, 2026-12-10).** Today the app ships with OpenRouter only.
The focus now is serving current users better (see
[04-02-ai-tools](04-02-ai-tools.md)), so the connections below wait. They are
recorded here so the work is ready when it is picked up.

| Connection                | Adapter                                         | Browser notes                                                                                                                                                                                                                       |
| ------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OpenRouter (shipping)     | `@tanstack/ai-openrouter` (installed)           | CORS works (verified with a real key). Override host with `serverURL`.                                                                                                                                                              |
| OpenAI                    | `@tanstack/ai-openai` (1.3.0, not installed)    | OpenAI's API accepts browser calls. Needs an API key: a ChatGPT Plus/Pro plan is not an API key.                                                                                                                                    |
| Anthropic (Messages API)  | `@tanstack/ai-anthropic` (1.3.1, not installed) | Needs the `anthropic-dangerous-direct-browser-access` header; verify the adapter sets it. Claude.ai plans are not API keys.                                                                                                         |
| Generic OpenAI-compatible | `@tanstack/ai-openai` + base URL                | One setting for Groq, Together, vLLM, LM Studio (has an "Enable CORS" switch) and Ollama's `/v1`. Confirm the adapter takes a base URL.                                                                                             |
| Ollama (native)           | `@tanstack/ai-ollama` (1.2.0, not installed)    | Allows `localhost` pages by default. The hosted site and the desktop WebView must be listed in `OLLAMA_ORIGINS`; Chrome also asks before a page reaches a local service. A small Go passthrough on desktop could remove that setup. |

When picked up:

- Check each adapter against the pinned `@tanstack/ai` 1.0.0 and add it to
  the browser-bundle guard (same test as step 1).
- Settings keep the connection type, base URL, model and key in the local
  `settings` row, as `aiApiKey` is kept today; it never syncs.
- Switching connections takes effect on the next message.
- The OpenRouter balance chip shows only for OpenRouter.

### 5. Desktop wiring

- Mount the shared AI tab in the desktop résumé workbench and the dashboard
  assistant; they already use the in-page connections.
- No sign-in or credits needed for local runs (own key). If the user has no
  key configured, show the Settings → AI prompt instead of the chat.

## Embeddings (later, after D13)

Moved here from the archived Go plan. Already built in phase 3:
`store.PutEmbedding` / `store.Similar` on Turso vectors (local-only table,
bindings generated). Nothing produces embeddings yet. When picked up:

- An embedder with `embed(texts)`, `model` and `dims`; where it runs is D13
  (Go with a local ONNX model, or the page calling a provider's
  `/v1/embeddings`). OpenRouter-only for now means a local model or a
  provider added from the step 4 roadmap.
- Store the model id next to each vector, so two models with the same
  dimensions never mix.
- One row → text function per collection, shared with the search tool.
- Re-embed changed rows in the background on `store:changed`; a rebuild
  action for model switches.
- Then a `semantic_search` tool (query → nearest rows across collections)
  running in the page like the other tools, and the dashboard search bar.

## Decisions needed

| #   | Question                                                    | Notes                                                                                                                                |
| --- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| D12 | Should web also run AI in the page (drop Nest's AI routes)? | **Decided 2026-12-10: yes.** Web runs AI in the page with no sign-in or credit check; Nest's AI module is unused and can be removed. |
| D13 | Where do embeddings run?                                    | 04 put them in Go (Turso vectors already there). With chat in the page, the embedder could be browser-side too. Decide before 04 §3. |

## Risks

- **Bundle size:** OpenRouter SDK + zod schemas; mitigated by lazy loading.
- **Long runs in a tab:** closing the page stops the run. Same as the Nest SSE
  today (the stream aborts on disconnect), so no regression.
- **Observability:** local runs skip Nest's usage logs; send run summaries to
  Urgentry/devtools instead.
- **Provider CORS changes:** a provider could block browser calls later; the Nest
  AI module (unused, not yet deleted) is the fallback to restore.

## Exit gate

- Nest AI specs pass with the services calling `@repo/ai-chat`.
- Browser-bundle guard passes for the runner and every adapter in use.
- Web: the `edit_resume` playbook completes end to end in the page with a
  real OpenRouter key (the dashboard assistant already did, 2026-12-10).
- Desktop: the AI tab completes `edit_resume` with OpenRouter. Other
  providers are on the long-term roadmap (step 4), not in this gate.
- Chat history persists on desktop across restarts (Go store).
