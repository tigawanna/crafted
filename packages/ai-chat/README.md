# @repo/ai-chat

The AI agent loop and client tools, shared by the web app and the desktop
WebView. Both run TanStack `chat()` **in the page** with the user's own
OpenRouter key; Nest has no AI routes (its AI module was removed on
2026-12-12). Tool schemas and definitions live in
`packages/isomorphic/src/agentic/`; the React UI in `packages/ui/src/ai/`.

| Path                                      | What it does                                                                                                    |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `src/agent/run-agent-chat.ts`             | `runAgentChat`: adapter, system prompt (cache marker), tools, lazy tools, loop limit, compaction.               |
| `src/agent/usage-log.ts`, `tool-stats.ts` | Per call and per run: tokens, cost, tool count, schema bytes, discovery and failed calls (console in the page). |
| `src/agent/trace/`                        | Middleware that records each run's tool calls; added only when the host registers a sink (desktop does).        |
| `src/resume/`, `src/dashboard/`           | Route setups: `resumeAgentInput` / `runResumeChat`, `dashboardAgentInput` / `runDashboardChat`, page context.   |
| `src/client/`                             | `localResumeConnection` / `localDashboardConnection`: the in-page `stream()` connections the hooks use.         |
| `src/tools/`                              | Client tools over the local `AppDb` (résumé, library, jobs, collections, undo, semantic search, settings page). |
| `src/chat/`                               | Chat persistence in the local database, context compaction, résumé handoff, résumé JSON diff.                   |
| `src/openrouter/`                         | OpenRouter text adapter, provider preferences, error mapping.                                                   |
| `src/settings/ai-settings.ts`             | AI settings type (key, model, routing), stored in the local `settings` row; never synced.                       |
| `src/guard/browser-bundle.test.ts`        | Fails if anything in the runners needs a Node built-in (esbuild, browser platform).                             |

`pnpm --dir packages/ai-chat tool-baseline` prints the tool count and schema
bytes each pack sends.

## Tools

- **Résumé chat** targets the **active résumé**: the one open in the editor
  until `set_active_resume`, `clone_resume`, `create_resume` or
  `tailor_resume_for_job` moves it. Section editors (`set_summary`,
  `set_skills`, `upsert_experience`, …) edit shared library rows, so every
  résumé using a row sees the change. `replace_resume_document` needs approval
  and its card shows a JSON diff. `get_playbook` gives the tool order for
  common tasks.
- **Page assistant** packs (`page-assistant-packs.ts` in isomorphic) send
  `query_collection` eagerly and `mutate_collection` (approval, field-diff card)
  plus the page's domain tools. `mutate_collection` cannot touch `resume`,
  `settings` or `resumeExperienceBullet`. Settings has its own pack backed by
  an `AppSettingsProvider` the host installs (desktop only today).
- **`semantic_search`** fuses keyword hits from the `AppDb` with meaning hits
  from a registered provider (desktop's `Service.Search`); without one it
  answers from words and says so.
- Rare tools are `lazy: true`: the model discovers their schemas on demand.
  `needsApproval: true` pauses the run and renders Approve/Deny inline.
- **Undo:** every write tool runs through `journaled()` in
  `src/tools/client-tools.ts`, recording the outbox `localSeq` range of its
  writes. `undo_last_ai_change` calls `revertOwnEvents`
  (`packages/app-db/src/resume/history/revert.ts`), which restores touched rows
  as new events and skips rows changed since by the user or another device.

## Rules

- No `node:` imports and no Node-only packages: the runners must bundle for
  the browser. The guard test enforces it.
- No server write tools: a server-side write would bypass the event log.
- Keep tool outputs structured and stable; models depend on field names.
- Only erasable TypeScript (no enums, no parameter properties) and `.ts`
  import extensions, as in `@repo/isomorphic`.
