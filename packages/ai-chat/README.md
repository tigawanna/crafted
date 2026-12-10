# @repo/ai-chat

The AI agent loop shared by Nest, the web app and the desktop WebView. One
TanStack `chat()` setup per route, with the user's own model key. Plan:
[docs/desktop/04-01-local-ai-in-browser.md](../../docs/desktop/04-01-local-ai-in-browser.md).

| File                                  | What it does                                                                                      |
| ------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `src/agent/run-agent-chat.ts`         | `runAgentChat`: adapter, system prompt (cache marker), tools, lazy tools, loop limit, compaction. |
| `src/agent/usage-log.ts`              | Middleware that logs tokens, cache hits and cost per call and per run.                            |
| `src/agent/types.ts`                  | `ChatRunParams`, `AgentModelSettings`, `ChatRunHost`, `ChatLogger` (Nest `Logger` or `console`).  |
| `src/resume/run-resume-chat.ts`       | Résumé workbench agent: `resumeAgentInput` (route settings) and `runResumeChat`.                  |
| `src/dashboard/run-dashboard-chat.ts` | Dashboard assistant: `dashboardAgentInput` and `runDashboardChat` (with compaction).              |
| `src/openrouter/adapter.ts`           | OpenRouter text adapter, provider preferences, model options.                                     |
| `src/guard/browser-bundle.test.ts`    | Fails if anything in the runners needs a Node built-in (esbuild, browser platform).               |

Rules:

- No `node:` imports and no Node-only packages: the runners must bundle for
  the browser. The guard test enforces it.
- Access checks (sign-in, premium, credits), rate limits and SSE stay in
  `apps/nest/src/ai/`. Nest calls `*AgentInput` and runs it through
  `AgentChatService`, which adds its logger.
- Only erasable TypeScript (no enums, no parameter properties) and `.ts`
  import extensions: production Nest loads these sources with Node's type
  stripping, as with `@repo/isomorphic`.
