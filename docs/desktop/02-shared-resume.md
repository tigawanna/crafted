# Phase 2 — Shared résumé components

Goal: one résumé editor in `@repo/ui`, rendered by web, desktop, and Storybook.
Hosts differ only in the adapter they pass.

## Starting point

The contract already exists. `ResumeWorkspaceAdapter`
(`packages/ui/src/resume/resume-workspace/resume-workspace-types.ts`) is a set
of async functions — `updateSummary`, `createExperience`, `reorderTalk`,
`planDocumentImport`, … — plus `resume: ResumeDetailDTO` and optional
`searches`. `ResumeWorkspaceProvider` / `useResumeWorkspace` provide it, and
web builds it in `event-sourced-resume-workspace.ts`.

So this phase does not design a provider. It removes what stops the existing
one from being host-neutral.

## What leaks today

| Import from `@/web/*`                                   | Used by                      | Move to                                   |
| ------------------------------------------------------- | ---------------------------- | ----------------------------------------- |
| `data-access-layer/resume/resume.types`                 | 7 forms + adapter types      | `@repo/isomorphic/resume/dto`             |
| `data-access-layer/query-keys` (`queryKeyPrefixes`)     | 7 forms (`meta.invalidates`) | adapter field or `@repo/isomorphic/query` |
| `modules/resume-import/plan-resume-import`, `reconcile` | adapter types, import review | `@repo/isomorphic/resume/import`          |
| `modules/links/link-form`                               | `LinksForm`                  | `packages/ui/src/resume/links/`           |
| `features/resume/resume-prompt`                         | `PromptCopySection`          | `@repo/isomorphic/resume/prompt`          |
| `data-access-layer/resume/resume-converters`            | `resume-workspace-utils`     | `@repo/isomorphic/resume/converters`      |

Rule for the move: pure types and functions go to `@repo/isomorphic`; React
pieces stay in `@repo/ui`. Web re-exports from the old paths during the move
so call sites can migrate in small PRs.

## Query invalidation

Forms call `useMutation` with `meta.invalidates: [queryKeyPrefixes.x]`. With
TanStack DB live queries, local writes already re-render, so most of these
tags exist for the remote mode. Options, in order of preference:

1. Drop the tags where every host uses live collections (check `mode`).
2. Otherwise add `invalidates?: { resume: QueryKey; library: QueryKey }` to the
   adapter so the host supplies keys; forms never import a key registry.

Keep the CLAUDE.md rule: invalidate through `meta.invalidates`, never
`invalidateQueries` in `onSuccess`.

## Adapters

| Host      | Adapter                                       | Backing                                |
| --------- | --------------------------------------------- | -------------------------------------- |
| Web       | `createEventSourcedResumeWorkspace` (exists)  | browser OPFS collections               |
| Desktop   | same function, fed the desktop `AppDb`        | Go-backed SQLite driver (phase 3)      |
| Storybook | `createMemoryResumeWorkspace({ seed })` (new) | plain objects in a React state reducer |
| Tests     | the memory adapter                            | —                                      |

Desktop should not need its own adapter. Once the web adapter takes the DB
as a parameter instead of importing the web singleton, desktop calls it with
its own DB. Move it to a shared package (e.g. `packages/resume-data/`) when it
no longer imports anything from `apps/web`.

The memory adapter lives in `packages/ui/src/resume/resume-workspace/memory/`
with a seed built from `@faker-js/faker` (already a root dev dependency).

## Storybook

- Add `packages/ui/.storybook/decorators/resume-workspace.tsx`: wraps a story
  in `QueryClientProvider` + `ResumeWorkspaceProvider` with the memory adapter.
  Stories opt in with `decorators: [withResumeWorkspace({ seed })]`.
- Stories under `packages/ui/stories/resume/`: each form, the edit panel,
  template picker, import review (with a canned `ResumeImportPlan`).
- Once the leaks are gone, remove the `@/web` and `@` → `apps/web/src`
  aliases from `.storybook/main.ts`; a story that still needs them fails fast.

## Order

1. Move DTO types; re-export from web. (No behaviour change.)
2. Move import planner, converters, prompt builder.
3. Move link-form helpers into the UI package.
4. Replace query-key imports (option 1 or 2 above).
5. Parameterise the web adapter by DB; move it to a shared package.
6. Memory adapter, decorator, stories.
7. Drop `@/web` from Storybook and desktop aliases. CI fails if
   `packages/ui/src/resume` imports `@/web` (lint rule or grep check).

## Exit gate

- `grep -r "@/web" packages/ui/src/resume` is empty.
- Résumé stories render with the memory adapter.
- Desktop route renders `ResumeEditPanel` with the shared adapter.
- `pnpm lint`, `pnpm check-types`, web résumé tests and E2E stay green.
