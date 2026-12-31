# Moving from Nest to the Go server

Status: **approved 2026-12-31**, with the credit wallet and the Repositories
page kept. Steps 1 to 7 are done on the branch `feat/retire-nest`, not merged.
Step 8 is open. Delete this file when Nest is gone.

Goal: `apps/sync` answers every API call and `apps/nest` is deleted. Nest still
serves 70 operations. **36 move to Go, 2 (GitHub) become direct calls from the
page, and 32 are dropped.** Of the dropped ones, 19 already answer 503 in
production because `SYNC_PROJECTION_ENABLED=false`, and nearly all the others
have no caller. No page or button that works today goes away.

No step changes a database table.

## Problems in production today

Found while listing the routes. The first is confirmed; the others come from
reading the code and need a look in production.

1. **Desktop sign-in cannot work through the Gateway.** `normalizePaths` in
   `infra/gcp/src/gateway/openapi/transform.ts` drops every `/api/auth/*` path,
   a leftover from Better Auth. A preflight to `/api/auth/desktop/code` and to
   `/api/auth/desktop/token` on the live Gateway returns 404, the same as a path
   that does not exist. Fixed in step 1.
2. **Custom claims and desktop sign-in lack rights in Firebase.** The Firebase
   project (`mkulima-mdogo-92c1b`) is not the one the servers run in (`cravfted`).
   Nothing in this repo grants the Nest account rights there, and Firebase refuses
   sign-in tokens signed from outside its own project. The code for step 3 is
   ready; the owner has to run a
   [one-time setup](firebase.md#letting-the-server-act-in-firebase-once).
3. **"Export CSV" on the admin waitlist** is a plain link, so it sends no token
   and the Gateway should refuse it. Fixed in step 3.
4. **Public rate limits are probably shared by all visitors.** Nest only trusts
   a loopback proxy, so behind the Gateway everyone looks like one address: five
   waitlist sign-ups a minute in total. Fixed in step 3.
5. **Nest reads the forwarded user header on public routes**, although
   [Firebase](firebase.md) says it does not. Whether the Gateway removes a
   header the caller wrote is not documented. The Go server never reads it on a
   public route, which settles it.

## Routes that move (36)

| Route                                                              | Called by                        | Step |
| ------------------------------------------------------------------ | -------------------------------- | ---- |
| `GET /health`, `GET /ready`                                        | Gateway, monitoring              | 2    |
| `GET /api/public-resumes/{id}` (public)                            | Web, the shared résumé page      | 2    |
| `GET /api/public-resumes/mine`                                     | Web, résumé editor               | 2    |
| `POST /api/public-resumes`, `POST …/unpublish`                     | Web, publish button              | 2    |
| `GET /api/public-resumes`, `PATCH …/{id}`, `POST …/{id}/unpublish` | Web, admin public résumés        | 2    |
| `POST /api/auth/desktop/code`                                      | Web, `/auth/desktop` page        | 3    |
| `POST /api/auth/desktop/token` (public)                            | Desktop app                      | 3    |
| `POST /api/waitlist` (public)                                      | Web, landing page form           | 3    |
| `POST /api/waitlist/claim`                                         | Web, claim button in the profile | 3    |
| `GET /api/admin/waitlist`, `…/stats`, `…/export`                   | Web, admin waitlist              | 3    |
| `PATCH /api/admin/waitlist/entries/{id}`                           | Web, admin waitlist              | 3    |
| `GET /api/credits`, `…/ledger`, `POST …/checks`                    | Web, Credits page and Settings   | 3    |
| `GET`, `PATCH /api/admin/credits/{userId}`, `…/ledger`, `…/grants` | Web, admin user page             | 4    |
| `GET /api/admin/users`                                             | Web, admin users and pickers     | 4    |
| `GET /api/admin/events`, `…/collections`, `…/users`                | Web, admin data                  | 4    |
| `GET /api/admin/tables`, `…/{table}`                               | Web, admin tables                | 4    |
| `GET`, `PATCH`, `DELETE /api/admin/tables/{table}/rows/{rowKey}`   | Web, admin row sheet             | 4    |
| `GET`, `POST /api/admin/tables/{table}/truncate`                   | Web, "Truncate" in admin tables  | 4    |
| `POST /api/admin/event-log/squash`                                 | Web, admin data                  | 5    |

Row edits keep working for ordinary tables (user, entitlement, waitlist). Edits
to synced tables stay refused, as in production today. The same goes for emptying
a table, with one rule Nest did not have: a table is also refused while synced
rows depend on it. In Nest, emptying `user` could delete the whole event log.

## GitHub repositories (2 routes become page calls)

Repositories shows nothing today because Nest never gets a GitHub token. Firebase
does hand one over, but only to the page, at the moment the user connects GitHub.
So the page keeps it and calls `api.github.com` itself, the way AI already works
with the user's own OpenRouter key:

- "Connect GitHub" links GitHub to the signed-in account (or confirms it again if
  it is already linked). It never switches the user to another account.
- The token stays in that browser and is removed on sign-out. It is never sent to
  our server, so there is no token table and nothing to leak from a log.
- No extra permission is requested, so only public repositories are listed.
  Private ones need GitHub's `repo` scope, which also allows writing.

## Routes that are dropped (32)

| Routes                                                                                               | Count | Why                                                                                                |
| ---------------------------------------------------------------------------------------------------- | ----- | -------------------------------------------------------------------------------------------------- |
| `legacy-import/*`                                                                                    | 13    | 503 in production; the import button is hidden                                                     |
| `admin/event-log`: `restore`, `empty`, `projection`, `requeue-failed`, `rebuild`, `rebuild/{userId}` | 6     | 503 in production; their buttons are hidden                                                        |
| `admin/event-log/backups`: list, create, drop                                                        | 3     | Only used by those hidden buttons, and a backup cannot be restored. Neon's own restore covers this |
| `admin/library/compact`, `…/prune`                                                                   | 2     | Hidden, and no client acts on the request they write                                               |
| `sync/compact`                                                                                       | 1     | Nothing calls it: `compactOnClient` is an empty stub                                               |
| `admin/waitlist`: add, read one, remove                                                              | 3     | No caller; `PATCH` already sets "removed"                                                          |
| `me`, `viewer`, `admin/session`                                                                      | 3     | No caller except one test helper, which can call `/api/sync/access`                                |
| `/api` greeting                                                                                      | 1     | No caller                                                                                          |

`/api/docs` and `/api/docs-json` are generated by Nest and go with it. The API
description becomes a file in the repo.

What people notice: Repositories and desktop sign-in start working. Admins also see
lists refresh after a change, and admin pages survive a reload: both were broken in
the web app and came up while testing the checks below.

## What depends on Nest without being a route

| Today                                                          | After                                                                                                                                                              |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Gateway spec** is exported from Nest on each deploy          | `apps/sync/api/openapi.yaml`, edited by hand and committed. A Go test fails if the file and the server's routes differ, or disagree about which are public         |
| **Web API client** (Kubb) is generated from a running Nest     | Generated from the same file. Function names stay, so web code does not change                                                                                     |
| **Weekly compactor** runs `node …/main.js` from the Nest image | The Go image with `compact` as its argument. Same limits; stays paused and dry-run                                                                                 |
| **`packages/event-log`** plans what to compact                 | Ported to `apps/sync/internal/compaction`. The TypeScript test cases become shared fixtures that both versions must pass                                           |
| **Custom claims**: Nest retries every 30 s while awake         | Sent right after the change. If that fails, tried again on the user's next `/api/sync/access`. No timer, so the server and Neon can sleep                          |
| **Firebase Admin SDK**                                         | A small client for the three Google calls we use: sign a token, read a user, set claims. The full Go SDK would bring in many more packages and slow the cold start |
| **Résumé document check** (Zod) when publishing                | JSON Schema generated from the same Zod schema, as the desktop app already does                                                                                    |
| **Local development**: web and desktop expect port 5040        | The Go server takes over 5040 and `pnpm dev` starts it. `.env` moves to `apps/sync`; the Drizzle config, seed script and admin CLI read it there                   |
| **Web end-to-end tests** start Nest                            | Start the Go server. Still run by hand, not in CI                                                                                                                  |
| **Spend guard** scales Nest to zero                            | Scales only the Go server                                                                                                                                          |

## Order

Each step is its own commit, so each can be merged and deployed alone. Nest stays
deployed until step 8: to undo a step, remove its paths from `SYNC_SERVER_PATHS`
and deploy. **Every merge to `main` deploys, so every one needs a go-ahead.**

0. **Deploy the Go server that exists.** Live since 2026-12-31; a signed-in web
   sync goes through it. The other live checks are in next steps, item 3.
1. **API description in the repo.** Add `openapi.yaml`, point the Gateway and
   Kubb at it, and stop dropping `/api/auth/desktop/*`. Desktop sign-in starts
   working, still on Nest. Nothing moves yet.
2. **Health and public résumés.** The first public route, so this adds the
   public handler that never looks at identity headers, limits by address, and
   allows `PATCH` and `DELETE` from the web app.
3. **Sign-in handoff, waitlist, wallet and claims.** Together, because they share the
   Google client. The Go service account gets permission to sign as itself and
   to manage Firebase users. Check problem 2 before and after.
4. **Admin users, wallets, events and tables.** Every change is logged with who made it,
   as now.
5. **Compaction.** The admin squash and the weekly job. Before the switch, both
   versions do a dry run on the same database copy and must plan the same
   deletions. This is the only step that can delete user history.
6. **Web app:** remove the dropped features, make Repositories work, and keep the
   credits pages and the truncate button working.
7. **Local development, end-to-end tests and docs** use the Go server.
8. **Remove Nest**, after a separate approval and a week with no requests in its
   Cloud Run log: the service, its account and image, `apps/nest`,
   `packages/event-log`, and the Nest steps in the deploy job.

## Acceptance checks

The move counts as a success only when all six work on the Go server. Run here on
2026-12-31 with a throwaway Postgres and the Firebase Auth emulator; nothing has
been checked in production.

| #   | Feature                       | Run locally, and seen                                                                                                                                                                                           | Still to check live                                                                                          |
| --- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 1   | Repositories page             | `repos.spec`: asks to connect, then searches, filters and saves. GitHub's answers and the token are stand-ins                                                                                                   | Connect a real GitHub account and see its repositories                                                       |
| 2   | Credits page                  | `credits.spec` with `E2E_CREDITS_ENABLED=true`: joining the waitlist gives 20 credits and a ledger line                                                                                                         | **Hidden in production** by `VITE_CREDITS_ENABLED` ([next steps](next-steps.md#owner-input-needed), input 8) |
| 3   | Credits block in Settings     | `credits.spec`: "20 résumé credits · spend paused"                                                                                                                                                              | Open Settings with a premium account. New accounts need the Firebase setup first (input 7)                   |
| 4   | Admin credit wallet page      | `admin.spec`: grants 5, takes 4 back, and a correction below zero changes nothing                                                                                                                               | Open one user as an admin                                                                                    |
| 5   | Admin button to empty a table | `admin.spec`: preview, typed name, rows older than a date, then all rows. `truncate_test.go`: refuses synced tables, tables synced rows depend on, a wrong name and half a date; logs who did it                | Open the preview only                                                                                        |
| 6   | Desktop sign-in               | `desktop-sign-in.spec`: browser, code, token, session; a code works once and only for the app that asked. Also run once with the desktop app's own Go sign-in code. The Gateway description contains both paths | A full sign-in from the installed app after the deploy **and** the Firebase setup (input 7)                  |

## How each step is checked

- Go tests against a real throwaway Postgres for every route: the answer, who is
  refused, and one user never seeing another's data.
- Public routes get a test that sends a forged `X-Apigateway-Api-Userinfo`
  header and is treated as anonymous.
- The tests run in the existing deploy job. No new CI, no new Nest tests.
- After each deploy: the moved pages once in the browser, and Nest's log to
  confirm the moved paths stopped arriving.
