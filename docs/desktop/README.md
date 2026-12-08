# Desktop (Wails) plan

Status: phase 1 done in code (manual device spike pending); **phase 2 done**
(exit gate passed 2026-12-08) — dashboard home, all library pages, jobs and the
résumé workbench (every tab but AI) render in web, desktop and Storybook from
`packages/ui` over an `AppDb` from context. **Phase 3 is next.** Branch
`feat/desktop`.

The desktop app is a Wails v3 shell (`apps/desktop`, Go module
`github.com/tigawanna/crafted/apps/desktop`) around a React frontend
(`apps/desktop/frontend`, package `@repo/desktop`) that reuses `@repo/ui`.
The goal is a local-first résumé app that signs in to the same CraVfted account
as the web app, edits résumés without the network, and optionally syncs and
talks to AI.

Progress and the working list live in [backlog](backlog.md).

## Order of work

Work is ordered by risk. Each phase has an exit gate; do not start the next
phase's implementation until the gate passes (design reading ahead is fine).

| Phase | Workstream                    | Why this order                                                 | Doc                                             |
| ----- | ----------------------------- | -------------------------------------------------------------- | ----------------------------------------------- |
| 0     | Discovery                     | Ground every later decision in the actual repo                 | [00-discovery](00-discovery.md)                 |
| 1     | Desktop sign-in via deep link | No auth → no sync, no AI, no shared account → no product       | [01-auth](01-auth.md)                           |
| **2** | Shared dashboard components   | One dashboard UI for web, desktop, Storybook; DB via context   | [02-shared-resume](02-shared-resume.md)         |
| 3     | Go-owned local persistence    | Local-first foundation; replaces WebView OPFS with a real file | [03-local-persistence](03-local-persistence.md) |
| 4     | Local AI endpoints            | Differentiator, but needs auth, data, and UI reuse first       | [04-local-ai](04-local-ai.md)                   |

Principles:

1. Prove auth before polishing architecture.
2. Adapter contracts over component rewrites. The résumé UI already has one
   (`ResumeWorkspaceAdapter`); finish it rather than invent another.
3. Swap the storage **driver**, not the data layer. `event-sourced-collection`
   and TanStack DB stay; only the SQLite driver underneath changes.
4. A Storybook/in-memory adapter lands with phase 2, not after.
5. OPFS in the WebView is a tolerated interim, not the final store.
6. AI is last, behind a flag, with the Nest endpoint as fallback.
7. API Gateway is optional. It is injected per deployment target; desktop and
   Nest work the same against the Gateway URL or Nest directly.

## Exit gates

- **Phase 1:** sign in from desktop through the system browser, land back in
  the app signed in, call an authenticated Nest route (`/api/sync/events` GET),
  quit, relaunch, still signed in. Sign-out clears the keychain entry.
- **Phase 2:** dashboard pages and the résumé editor render in web, desktop,
  and Storybook with no `@/web/*` imports under `packages/ui/src/`. Only the
  `AppDb` handed to `AppDbProvider` (and host link slots) differ.
- **Phase 3:** desktop reads and writes résumés with the network off. The DB
  file lives in the OS app-data dir. Managed sync still works when on.
- **Phase 4:** with the flag on and a local model available, résumé chat
  streams through Go with the same SSE chunks the Nest endpoint emits.

## Decisions needed from the owner

These block or shape a phase. Defaults are the recommendation in each doc.

| #   | Question                                                        | Default                                                                                                   | Blocks  |
| --- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------- |
| D1  | Desktop callback                                                | **Decided:** `cravfted://` (+ `cravfted-dev://` outside prod); RFC 8252 loopback in every env as fallback | Phase 1 |
| D2  | Desktop session model                                           | Nest-minted Firebase custom token via PKCE handoff                                                        | Phase 1 |
| D3  | OK for Nest's runtime SA to get `iam.serviceAccounts.signBlob`? | Yes, on itself only (needed for `createCustomToken`)                                                      | Phase 1 |
| D4  | Is desktop a premium-only surface, or free like local web?      | Free locally; sync/AI keep the existing entitlement checks                                                | Phase 1 |
| D5  | Go SQLite library                                               | `modernc.org/sqlite` (pure Go, no cgo)                                                                    | Phase 3 |
| D6  | Should desktop import an existing browser (OPFS) DB?            | Not needed: pull from managed sync instead                                                                | Phase 3 |
| D7  | Local AI runtime                                                | Talk to a user-run OpenAI-compatible server (Ollama etc.)                                                 | Phase 4 |
| D8  | Is server fallback allowed when the local model is unavailable? | Yes, with the usual credit checks                                                                         | Phase 4 |

Terminology: the brief that started this plan said "Cred" (the product, here
CraVfted), "TinyBase/transact-style" (here `event-sourced-collection` on
TanStack DB), and "Taki" (read here as TanStack AI, which Nest uses). Correct
this section if any of those readings are wrong.

## Related

- [Event log](../event-log.md) — the outbox and sync contract desktop reuses.
- [Firebase](../firebase.md) — identity model; desktop must not add a second
  auth runtime.
- [`apps/desktop/README.md`](../../apps/desktop/README.md) — how to run Wails.
