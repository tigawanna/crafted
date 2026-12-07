# Phase 0 — Discovery report

Snapshot of the repo on `feat/desktop` (2026-12-07). Re-check paths before
relying on them; this is a point-in-time map, not a contract.

## Wails shell

| Item               | Finding                                                                                                     |
| ------------------ | ----------------------------------------------------------------------------------------------------------- |
| Version            | `github.com/wailsapp/wails/v3 v3.0.0`, `@wailsio/runtime 3.1.0`                                             |
| Entry              | `apps/desktop/main.go` — one window, `GreetService`, demo `time` event                                      |
| Build config       | `apps/desktop/build/config.yml`; identifier `com.cravfted.desktop`                                          |
| Bindings           | `apps/desktop/frontend/bindings/` (generated; `wails("./bindings")` Vite plugin)                            |
| Custom protocols   | **Not configured.** NSIS and nfpm templates already have protocol hooks waiting for a `protocols:` entry    |
| Deep-link delivery | Wails emits `events.Common.ApplicationLaunchedWithUrl` (macOS: Apple Event; Linux: `os.Args[1]` with `://`) |
| Single instance    | `application.Options.SingleInstance` with `OnSecondInstanceLaunch` exists — **not enabled**                 |
| Go workspace       | Root `go.work` uses `./apps/desktop`; Go 1.26                                                               |
| Turbo              | Root `dev`/`build`/`test` exclude desktop (WebKitGTK); use `pnpm desktop:dev` / `desktop:ui`                |

## Desktop frontend

- `apps/desktop/frontend/vite.config.ts` aliases `@/components` → `packages/ui/src`
  and **`@/web` → `apps/web/src`**. Anything in `@repo/ui` that still imports
  `@/web/*` drags web code (and its env, Firebase config, OPFS DB) into desktop.
- Routes: `__root.tsx`, `_dashboard/index.tsx`. No auth, no data layer yet.
- Already depends on `event-sourced-collection`, `@tanstack/db`, React Query, Router.

## Web auth (what desktop must interoperate with)

- Contract: `apps/web/src/services/auth/types.ts` (`AuthService`, `AuthSnapshot`).
- Firebase wrapper: `apps/web/src/lib/firebase/auth.ts` (`FirebaseAuthGateway`;
  popup OAuth, `onIdTokenChanged`, `getIdToken`).
- Routes: `apps/web/src/routes/auth/` (`index`, `signup`, `github`, `action`).
- `sanitizeReturnTo` (`services/auth/return-to.ts`) only allows same-origin
  relative paths — a desktop redirect must not go through it.
- Nest verifies Firebase ID tokens; Gateway validates the JWT only. Nest uses
  `firebase-admin` (`apps/nest/src/auth/firebase/`) for claims.
- **No OAuth/OIDC authorization server exists.** Firebase does not issue
  authorization codes to third-party redirect URIs, so "PKCE + code exchange"
  has to be a small Nest handoff we build (see [01-auth](01-auth.md)).

## Local storage

- Data layer: `event-sourced-collection` 0.0.16 (exports `.`, `./browser`,
  `./node`, `./react`, `./react-native`) over TanStack DB.
- Web wiring: `apps/web/src/data-access-layer/event-sourced/collection.ts`
  (`createBrowserEventSourcedDB`, ~25 collections), OPFS recovery in
  `event-sourced/recovery/`.
- Persistence: `@tanstack/browser-db-sqlite-persistence` (wa-sqlite in OPFS).
  `@tanstack/db-sqlite-persistence-core` defines a tiny `SQLiteDriver`
  (`exec`, `query`, `run`, `transaction`). **This is the seam for a Go driver.**
- Sync transport: `apps/web/src/modules/sync/client/sync-transport.ts`
  (`createCookieSyncTransport`, bearer ID token despite the name).

## Shared résumé components

- `packages/ui/src/resume/` — editor forms, workspace context, import review.
- Adapter exists: `ResumeWorkspaceAdapter` in
  `resume-workspace/resume-workspace-types.ts`, provided by
  `ResumeWorkspaceContext.tsx`. Web implementation:
  `apps/web/src/data-access-layer/event-sourced/resume/event-sourced-resume-workspace.ts`,
  wired in `routes/_dashboard/resumes/$resumeId/-components/resume-workbench/ResumeWorkbenchProvider.tsx`.
- Leaks (imports from `@/web/*`): `resume.types` (7 files), `query-keys` (7),
  `resume-import/plan-resume-import` + `reconcile`, `links/link-form`,
  `features/resume/resume-prompt`, `resume-converters`.
- Forms call `useMutation` directly and tag `queryKeyPrefixes` for invalidation.

## Storybook

- `packages/ui/.storybook/` — one global decorator (theme + `TooltipProvider`).
  Aliases `@/web` and `@` to `apps/web/src`. No résumé stories, no data providers.

## AI

- Nest `apps/nest/src/ai/ai.controller.ts`: `POST /api/ai/dashboard-assistant`,
  `POST /api/ai/event-sourced-resume-tailor`. Auth + premium/wallet checks
  (`ai-access.service.ts`), SSE via `toServerSentEventsResponse` (`ai-sse.ts`).
- Model: TanStack AI 1.0 + `@tanstack/ai-openrouter`, compaction via
  `@tanstack/ai-compaction`. Routing in `@repo/isomorphic/agentic/routing`.
- Tools run **in the browser** against local collections
  (`apps/web/src/features/agentic-tools/README.md`); the server only streams.
  That makes a local model a transport swap, not a tool rewrite.
- Browser already has OpenRouter key/model settings (`apps/web/src/lib/openrouter/`).

## Risks

| Risk                                                                  | Impact | Mitigation                                               |
| --------------------------------------------------------------------- | ------ | -------------------------------------------------------- |
| Firebase has no code-for-token redirect flow for native apps          | High   | Nest PKCE handoff → custom token ([01-auth](01-auth.md)) |
| `createCustomToken` on Cloud Run needs `signBlob` on the runtime SA   | High   | IAM grant in `infra/gcp` (owner decision D3)             |
| Linux deep links only register from an installed `.desktop` file      | Medium | Dev uses a loopback fallback; test packaged builds       |
| Second launch with URL starts a new process unless single-instance on | Medium | Enable `SingleInstance`, forward URL to first instance   |
| `@/web` alias pulls web runtime into desktop                          | Medium | Phase 2 removes the leaks, then drop the alias           |
| OPFS in WebKitGTK/WebView2 is less proven than Chrome                 | Medium | Spike early; Go driver (phase 3) removes the dependency  |
| Wails binding round-trip per SQL statement may be slow on hydrate     | Medium | Batch `query`; measure on a seeded 16k-event DB          |
