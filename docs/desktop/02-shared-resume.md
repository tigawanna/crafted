# Phase 2 — Shared dashboard components

Goal: the dashboard UI lives in `@repo/ui` and renders in web, desktop, and
Storybook. Desktop is dashboard-only (no landing, auth pages, or admin). Hosts
differ only in **which database they hand to the components** and in routing.

Status:

| Part                                                        | State                                                                                                                   |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `@repo/app-db`: collection configs, `AppDb` type            | **Done** (`packages/app-db/src/collections/`)                                                                           |
| `AppDbProvider` / `useAppDb` context                        | **Done** (`packages/app-db/src/react/`)                                                                                 |
| Memory driver + sample seed                                 | **Done** (`packages/app-db/src/memory/`, 4 tests)                                                                       |
| Web provides the shared context                             | **Done**; `useEventSourcedDb` is an alias of `useAppDb`                                                                 |
| `packages/ui` off the web DB provider                       | **Done** (6 files now use `useAppDb`)                                                                                   |
| Dashboard home widgets hoisted                              | **Done** (`packages/ui/src/dashboard-home/`)                                                                            |
| Desktop `_dashboard` shell on a memory `AppDb`              | **Done** (`apps/desktop/frontend/src/data-access-layer/`)                                                               |
| Storybook memory-DB loader/decorator + stories              | **Done** (`.storybook/decorators/app-db.tsx`)                                                                           |
| Row helpers (`row-helpers`, `library-resolve`, layout rows) | **Done** (`packages/app-db/src/rows/`; web re-exports)                                                                  |
| List query/search helpers + `find-existing`                 | **Done** (`packages/app-db/src/query/`, tests moved)                                                                    |
| List scaffold + résumé filter                               | **Done** (`packages/ui/src/library/`)                                                                                   |
| Notes end to end (web, desktop, Storybook)                  | **Done** (`packages/ui/src/library/notes/`)                                                                             |
| All 13 library pages + experience detail                    | **Done**; desktop mounts the same routes                                                                                |
| Jobs list + job detail                                      | **Done** (`packages/ui/src/library/jobs/`)                                                                              |
| Credit gate (host-registered check)                         | **Done** (`@repo/app-db/resume/credit-gate`)                                                                            |
| Résumé editor internals off `@/web`                         | **Done**: DTOs, converters, prompt, query keys in isomorphic; import planner and workspace in app-db                    |
| Résumé workbench (`/resumes/$resumeId`)                     | **Shared except AI**: tabs, actions sheet, history (`/resumes/$resumeId/events`); web adds AI, sign-in and Make public  |
| `@/web` imports in shared packages                          | **None**; aliases removed from ui, libs, Storybook and desktop; `pnpm lint` runs `scripts/check-package-boundaries.mjs` |

## Model

The review notes below replaced the first plan (hoisting the data layer into
`@repo/isomorphic`). What is shared is the **shape** of the database and the
**components**; how the database is opened is per host.

```text
@repo/app-db            schemas, appCollectionConfigs, AppDb type,
                        AppDbProvider/useAppDb, memory driver
   ▲            ▲              ▲
web DAL      desktop DAL     Storybook / tests
OPFS SQLite  memory → Go     memory + sample seed
(provider.tsx) SQLite (ph.3) (appDbLoader + withAppDb)
   └───── <AppDbProvider db={…}> ─────┘
                   │
        @repo/ui components: const db = useAppDb();
        useLiveQuery(q => q.from({ row: db.collections.resumeNote }) …)
        db.collections.resumeNote.insert/update/delete
```

Rules:

1. Shared components call `useAppDb()` and use `db.collections.<table>`
   (live queries, insert/update/delete, transactions). They never import a
   host data layer, OPFS, Firebase, or `@/web/*`.
2. Each host owns its router (web: TanStack Start, desktop: TanStack Router)
   at the root. Shared components call router APIs directly (`Link`,
   `useNavigate`, `getRouteApi(id).useSearch()`). Both hosts mount the same
   paths with the same `validateSearch`, so the same component behaves the
   same. Do not share the router or wrap links in slots. A shared `Link` to a
   route a host lacks fails that host's type check (`HostRouteTree`), which is
   how drift gets caught.
3. Host-only features (assistant, credits, legacy import, admin) are optional
   callbacks or slots. Desktop leaves them out.
4. The memory driver is the only DB Storybook uses. Desktop uses it until
   phase 3 swaps the body of `openDesktopDb()` for Go-owned SQLite.

## What exists

- `packages/app-db/src/memory/memory-persistence.ts` implements TanStack DB's
  `PersistenceAdapter` over Maps (`loadSubset` returns all rows; the live
  query filters). `createMemoryAppDb({ seed })` runs the real
  `createEventSourcedDB`, so outbox, events, and sync APIs behave as in web.
  Seed rows go through a mock sync backend, so they arrive as synced rows.
- `sampleLibrarySeed` is deterministic (fixed timestamps) for stable stories.
- Desktop: `routes/_dashboard/route.tsx` wraps every route in
  `DesktopDbProvider`. Non-production builds seed the sample library; the home
  shows a banner while data is in memory (`desktopDbPersists = false`).
- Storybook: `loaders: [appDbLoader({ seed })]` + `decorators: [withAppDb]`
  give each story a fresh DB. `stories/dashboard-home/` covers the widgets.

## Next slices

Do these in order; each one should leave web E2E green and add the page to
desktop and Storybook in the same change.

Done: row helpers, list scaffold, and notes (steps 1–3 of the original list).

### Pattern for a library entity (copy notes)

- List and forms go to `packages/ui/src/library/<entity>/`. Read search with
  `resumeFilteredListSearchSchema.parse(getRouteApi(ROUTE_ID).useSearch())`;
  `ROUTE_ID` is the shared id (`/_dashboard/<entity>/`), typed per host through
  `HostRouteTree` (web and desktop each register theirs in
  `lib/tanstack/register-route-ids.ts`).
- Data: `useAppDb()`; owner for new rows: `useAppDbUserId()` (web passes the
  viewer id; desktop passes none until phase 3 knows the Postgres user id).
- Web-only buttons (legacy import) come in through `extraActions`.
- Routes: web keeps `routes/_dashboard/<entity>/index.tsx` with
  `validateSearch`; desktop adds the same file under its `_dashboard`.
- Story: `withDashboardRoute({ path: "<entity>/", initialUrl })` +
  `withAppDb` + `appDbLoader({ seed })`; override the URL per story with
  `parameters.routerUrl`.
- Keep each file under 200 lines (notes split the table/cards view into
  `NoteListItems.tsx`).

Remaining:

1. **AI tab.** Web-only until phase 4; cover letters and application answers
   come with it. Everything else in the workbench is shared, including the
   actions sheet (`workbench/actions/`, slots for host buttons) and event
   history (`resume/history/`, logic in `@repo/app-db/resume/history`). Seeded
   memory rows show a 1970 "received" time in history because the library's
   mock sync backend stamps seeded events with `timestamp: 0`.
2. **Split oversized files.** Moved list pages are 270–340 lines, and three
   moved modules are over 200: `isomorphic/resume/converters/document-to-insert.ts`
   (one 300-line function), `app-db/resume-import/sections.ts`, and
   `plan-resume-import.ts`. Split each by responsibility.
3. **Web-only chrome stays in web.** The dashboard sidebar, managed-sync
   controls, credits dialog, consent banner, legal layout and auth toolbar
   moved from `packages/ui` to `apps/web/src/routes/**/-components/`; they read
   the Firebase viewer and web sync modules. If desktop needs a sidebar, build
   it from `packages/ui/src/sidebar/` with a host auth/sync context instead of
   moving these back.
4. **Tests.** The workspace, import planner, and workbench store tests still
   run in web against the moved modules (through the old paths). Move them next
   to the code once app-db/ui have a node SQLite test DB or use the memory DB.

Out of scope for desktop: landing, `/auth/*`, admin, credits purchase, and
the dev routes.

## Exit gate (passed 2026-12-08)

- [x] No `@/web` imports under `packages/`; the desktop, Storybook, ui and
      libs `@/web` aliases are gone (`pnpm lint` enforces it).
- [x] Library pages and the résumé editor render in web, desktop, and
      Storybook from the same components; only the `AppDb` and host slots
      differ (stories: `Library/Pages`, `Library/Notes`, `Resume/Workbench`).
- [x] `pnpm lint`, `pnpm check-types`, unit tests (app-db 25, isomorphic 31,
      web 222) and the résumé E2E specs pass.

## Review notes (owner)

Some review notes that are in here is that, yes, we want to hoist a lot of things. But the way you're suggesting leaves a bit to desired. First of all, you're trying to hoist the data layer and put it inside isomorphic, which is kind of it's okay. It's cute. But now I think that we shouldn't do that. What we should do is figure out a way in to rewrite the inputs to those data layer based on where you are. Because for example, since we can't use OFs reliably in the Well desktop desktop web view, then that means that we're going to have to read directly from the SQ light. and that means that our data access layer, we need to be a bit different because it's going to read from the it's going to read from another data source, it's not going to read directly from the from the event source collection. So this means that if we have a shared. TheData access layer. Then that's going to be tricky to trend detangle the two. So in this case, I think what we need to yank out is the components themselves that consume all of this. If possible, everything will be piped down via via the context. And then they just have a D B that they can call. And the D B will be a collection of collections so they can say D B dots tables D B dots table name dots. There no more transect queries that you can run. But where they importing from will be they a bit different thing because the data access layer will vary from implementation to implementation. So that's one thing I want us to work on. Yes, so mostly let's just figuring out the components. Look at the resume based components, everything inside dashboard. Figure out how we can divide that. we can hoist it out. So that those components are the only reusable component. And then even install a book when we do, let's say you call the resume editor, you will wrap itina in that in that context, provided it with a Db and that Db will probably import from a data access layer and that data access layer will now have like the in memory and Db without without the OF or even the way backend, it's just in memory because we are just trying to see how it looks..
