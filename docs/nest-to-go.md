# Moving from Nest to the Go server

Status: **waiting for approval, no code written yet** (2026-12-31). Open
decisions are in [next steps](next-steps.md). Delete this file when Nest is gone.

Goal: `apps/sync` answers every API call and `apps/nest` is deleted. Nest still
serves 70 operations. **27 move to Go and 43 are dropped.** Of the dropped ones,
19 already answer 503 in production because `SYNC_PROJECTION_ENABLED=false`, and
the others are switched off, a dead end, or have no caller, except the truncate
button and the credits views.

No step changes a database table.

## Problems in production today

Found while listing the routes. The first is confirmed; the others come from
reading the code and need a look in production.

1. **Desktop sign-in cannot work through the Gateway.** `normalizePaths` in
   `infra/gcp/src/gateway/openapi/transform.ts` drops every `/api/auth/*` path,
   a leftover from Better Auth. A preflight to `/api/auth/desktop/code` and to
   `/api/auth/desktop/token` on the live Gateway returns 404, the same as a path
   that does not exist. Fixed in step 1.
2. **Custom claims may not be reaching Firebase.** Setting them needs a Firebase
   Auth role, and nothing in this repo grants one to the Nest service account.
   If nobody granted it by hand, `auth_claim_outbox` is full of `failed` rows.
   Fixed in step 3.
3. **"Export CSV" on the admin waitlist** is a plain link, so it sends no token
   and the Gateway should refuse it. Fixed in step 3.
4. **Public rate limits are probably shared by all visitors.** Nest only trusts
   a loopback proxy, so behind the Gateway everyone looks like one address: five
   waitlist sign-ups a minute in total. Fixed in step 3.
5. **Nest reads the forwarded user header on public routes**, although
   [Firebase](firebase.md) says it does not. Whether the Gateway removes a
   header the caller wrote is not documented. The Go server never reads it on a
   public route, which settles it.

## Routes that move (27)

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
| `GET /api/admin/users`                                             | Web, admin users and pickers     | 4    |
| `GET /api/admin/events`, `…/collections`, `…/users`                | Web, admin data                  | 4    |
| `GET /api/admin/tables`, `…/{table}`                               | Web, admin tables                | 4    |
| `GET`, `PATCH`, `DELETE /api/admin/tables/{table}/rows/{rowKey}`   | Web, admin row sheet             | 4    |
| `POST /api/admin/event-log/squash`                                 | Web, admin data                  | 5    |

Row edits keep working for ordinary tables (user, entitlement, waitlist). Edits
to synced tables stay refused, as in production today.

## Routes that are dropped (43)

| Routes                                                                                               | Count | Why                                                                                                |
| ---------------------------------------------------------------------------------------------------- | ----- | -------------------------------------------------------------------------------------------------- |
| `legacy-import/*`                                                                                    | 13    | 503 in production; the import button is hidden                                                     |
| `admin/event-log`: `restore`, `empty`, `projection`, `requeue-failed`, `rebuild`, `rebuild/{userId}` | 6     | 503 in production; their buttons are hidden                                                        |
| `admin/event-log/backups`: list, create, drop                                                        | 3     | Only used by those hidden buttons, and a backup cannot be restored. Neon's own restore covers this |
| `admin/library/compact`, `…/prune`                                                                   | 2     | Hidden, and no client acts on the request they write                                               |
| `sync/compact`                                                                                       | 1     | Nothing calls it: `compactOnClient` is an empty stub                                               |
| `credits`, `credits/checks`, `credits/ledger`                                                        | 3     | The old monthly wallet, off in production. Résumé credits replaced it                              |
| `admin/credits/*`                                                                                    | 4     | Same wallet, from the admin side                                                                   |
| `github/repos`, `github/repos/search`                                                                | 2     | Always answer "no token": Firebase gives us no GitHub token to use                                 |
| `admin/tables/{table}/truncate`: preview, run                                                        | 2     | Empties a whole table from a web page. Safer as SQL                                                |
| `admin/waitlist`: add, read one, remove                                                              | 3     | No caller; `PATCH` already sets "removed"                                                          |
| `me`, `viewer`, `admin/session`                                                                      | 3     | No caller except one test helper, which can call `/api/sync/access`                                |
| `/api` greeting                                                                                      | 1     | No caller                                                                                          |

`/api/docs` and `/api/docs-json` are generated by Nest and go with it. The API
description becomes a file in the repo.

What users would notice: the **Repositories** page (a dead end today), the
**Credits** page and the credits block in Settings go away. Admins lose the
wallet page and the truncate button.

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

0. **Deploy the Go server that exists.** Merge `feat/go-sync-server` and
   `ci/go-sync-tests`, then run the live checks in next steps, item 3.
1. **API description in the repo.** Add `openapi.yaml`, point the Gateway and
   Kubb at it, and stop dropping `/api/auth/desktop/*`. Desktop sign-in starts
   working, still on Nest. Nothing moves yet.
2. **Health and public résumés.** The first public route, so this adds the
   public handler that never looks at identity headers, limits by address, and
   allows `PATCH` and `DELETE` from the web app.
3. **Sign-in handoff, waitlist and claims.** Together, because they share the
   Google client. The Go service account gets permission to sign as itself and
   to manage Firebase users. Check problem 2 before and after.
4. **Admin users, events and tables.** Every change is logged with who made it,
   as now.
5. **Compaction.** The admin squash and the weekly job. Before the switch, both
   versions do a dry run on the same database copy and must plan the same
   deletions. This is the only step that can delete user history.
6. **Remove the dropped features from the web app.**
7. **Local development, end-to-end tests and docs** use the Go server.
8. **Remove Nest**, after a separate approval and a week with no requests in its
   Cloud Run log: the service, its account and image, `apps/nest`,
   `packages/event-log`, and the Nest steps in the deploy job.

## How each step is checked

- Go tests against a real throwaway Postgres for every route: the answer, who is
  refused, and one user never seeing another's data.
- Public routes get a test that sends a forged `X-Apigateway-Api-Userinfo`
  header and is treated as anonymous.
- The tests run in the existing deploy job. No new CI, no new Nest tests.
- After each deploy: the moved pages once in the browser, and Nest's log to
  confirm the moved paths stopped arriving.
