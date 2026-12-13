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

**Done 2026-12-12.** Nothing AI-specific is left in `apps/web` except the
publish button and the route files.

- `@repo/ai-chat`: client tools and `LocalToolContext` (`src/tools/`), chat
  persistence, compaction, handoff and diffs (`src/chat/`), page context and
  experience snapshot (`src/dashboard/`), OpenRouter helpers
  (`src/openrouter/`), AI settings types, connections. React-free; the
  browser-bundle guard still holds.
- `@repo/app-db`: row helpers the tools write through (cover letters,
  application answers, assistant skills, starter résumé) and an in-memory
  `openTestAppDb` for tests.
- `@repo/ui` (`src/ai/`): the résumé AI tab and previews, the dashboard
  assistant, the AI settings form, sheet and launcher, the hooks, and
  `ResumeAiWorkbenchView` / `aiWorkbenchPanel`. Hooks read the database
  through `useAppDb` / `useAppDbUserId`. `packages/ui` now runs its own tests
  (`vitest run`).
- Cover letters, application answers and assistant skills pages are in
  `@repo/ui` too, since the AI cards link to them.
- Web-only pieces stay behind props: publishing is a `renderPublish` slot.
  The sign-in, waitlist and credits links in `ChatErrorNotice` were removed
  (only Nest's hosted AI produced those errors). The terms link is absolute.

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

**Built 2026-12-12; not yet run in the app with a real key.**

- The résumé workbench has the AI tab (full-height, same as web); the
  dashboard assistant is mounted in the shell; Settings → AI shows the AI
  settings form inline (web and desktop, 2026-12-13); the assistants open the
  same form in a side sheet.
- Desktop mirrors `/cover-letters`, `/cover-letters/$coverLetterId`,
  `/application-answers`, `/assistant-skills` and `/assistant-skills/$skillId`
  and lists them in the sidebar.
- No sign-in or credits for local runs. Without a key the composer says so and
  its model button opens AI settings, as on web.
- Desktop's home route (`/_dashboard/`) maps to the dashboard assistant setup.
- No publishing on desktop yet (the preview has no publish button).
- New rows from the AI get `userId` null on desktop, like every other desktop
  write today (the desktop `AppDbProvider` is not given the session's user).

## Embeddings (D13 decided)

Moved to its own plan: [04-03-embeddings-and-search](04-03-embeddings-and-search.md)
(local ONNX Runtime + EmbeddingGemma or OpenRouter, a durable job queue in
the Go store, and search across every collection).

## Decisions needed

| #   | Question                                                    | Notes                                                                                                                                                                                                   |
| --- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D12 | Should web also run AI in the page (drop Nest's AI routes)? | **Decided 2026-12-10: yes.** Web runs AI in the page with no sign-in or credit check; Nest's AI module is unused and can be removed.                                                                    |
| D13 | Where do embeddings run?                                    | **Decided 2026-12-12:** a background durable workflow backed by SQLite (desktop's Turso store), driven from an Embeddings settings page. Web may be a no-op. See [Embeddings](#embeddings-d13-decided). |

## Risks

- **Bundle size:** OpenRouter SDK + zod schemas; mitigated by lazy loading.
- **Long runs in a tab:** closing the page stops the run. Same as the Nest SSE
  today (the stream aborts on disconnect), so no regression.
- **Observability:** local runs skip Nest's usage logs; send run summaries to
  Urgentry/devtools instead.
- **Provider CORS changes:** a provider could block browser calls later. The
  Nest AI module was deleted on 2026-12-12; restoring a server route would
  mean bringing it back from git history (`apps/nest/src/ai/`).

## Exit gate

- Nest AI module removed (done 2026-12-12).
- Browser-bundle guard passes for the runner and every adapter in use.
- Web: the `edit_resume` playbook completes end to end in the page with a
  real OpenRouter key (the dashboard assistant already did, 2026-12-10).
- Desktop: the AI tab completes `edit_resume` with OpenRouter. Other
  providers are on the long-term roadmap (step 4), not in this gate.
- Chat history persists on desktop across restarts (Go store).
