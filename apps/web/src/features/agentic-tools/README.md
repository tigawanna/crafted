# Agentic tools (web re-exports)

Nothing here is implementation. Each file re-exports a module from
`@repo/isomorphic/agentic/` so older web imports keep working; the two tests
left (`shared/playbooks.test.ts`, `experience-snapshot.test.ts`) check those
shared modules from the web side. Add new code to the packages, not here.

| What                                        | Where                                                               |
| ------------------------------------------- | ------------------------------------------------------------------- |
| Tool schemas, definitions, page packs       | `packages/isomorphic/src/agentic/`                                  |
| Agent loop, client tools, undo, persistence | `packages/ai-chat` (map in its README)                              |
| Résumé AI tab, page assistant, AI settings  | `packages/ui/src/ai/`                                               |
| In-page connections (web and desktop)       | `packages/ai-chat/src/client/`, used by `packages/ui/src/ai/hooks/` |

There is no server AI: Nest has no AI routes, and both assistants run in the
page with the user's own OpenRouter key.
