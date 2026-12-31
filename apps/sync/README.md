# Sync server (`apps/sync`)

A small Go server for the calls every device makes all day: push, pull, and
"how many résumés do I have left?". It is separate from Nest so that Cloud Run
can stop it between syncs and start it again in milliseconds. Sign-up, waitlist,
public résumés, admin edits and compaction stay in [`apps/nest`](../nest/README.md).

| Route                   | Answers                                                             |
| ----------------------- | ------------------------------------------------------------------- |
| `GET /api/sync/access`  | `{ allowed, reason, resumes: { used, limit } }`: the credit balance |
| `POST /api/sync/events` | Stores a batch of edits: `{ confirmed, failed? }`                   |
| `GET /api/sync/events`  | Edits after `?since=`, at most 200 rows or 3.5 MB                   |
| `GET /api/admin/stats`  | Counts for the admin dashboard (admins only)                        |
| `GET /health`, `/ready` | Process is up; database answers                                     |

In production the same Gateway address serves both servers:
`SYNC_SERVER_PATHS` in `infra/gcp/src/gateway/openapi/policy.ts` lists the paths
that come here. Nest keeps its own copy of these routes, for local development
and as the way back. Nest's copy does not count résumés.

## Résumé credits

One credit is one résumé held right now. The rule and the plan limits are in
`internal/resumes`; how it behaves for users is in
[Auth, waitlist, credits, and sync](../../docs/nestjs/auth-waitlist-credits.md#résumé-credits).

## Where things are

| Folder              | Job                                                          |
| ------------------- | ------------------------------------------------------------ |
| `main.go`           | Start, listen, stop cleanly                                  |
| `internal/server`   | Routes, sign-in check, rate limit, CORS                      |
| `internal/auth`     | Who is calling: Gateway hop, or a Firebase token locally     |
| `internal/account`  | The app user behind that identity, and whether they may sync |
| `internal/resumes`  | Credits: which résumés a user holds and what may be added    |
| `internal/events`   | Push and pull on `sync_event`                                |
| `internal/stats`    | Admin counts                                                 |
| `internal/models`   | Structs and column names, generated from Drizzle             |
| `internal/database` | Opens Postgres                                               |

## Database rules

- Queries use [`dbx`](https://github.com/pocketbase/dbx), like the desktop app.
  Raw SQL goes through dbx's `NewQuery(...).Bind(...)`, and only where the
  builder cannot say it: the recursive credit query, the advisory locks and the
  bulk insert.
- Drizzle owns the tables. This server never creates or changes one. After
  changing a table it uses, run `pnpm --filter @repo/db db:generate:sync` and
  commit `internal/models/models_gen.go`; a renamed column then fails the build.
- Every push takes the same two locks as Nest and compaction
  ([Event log](../../docs/event-log.md#2-pessimistic-locks)).

## Run and test

```bash
cp .env.example .env
```

```bash
set -a; . ./.env; set +a; go run .
```

```bash
go vet ./... && sh scripts/test-e2e.sh -race
```

`test-e2e.sh` starts a throwaway PGBoxDB database and applies the real Drizzle
migrations. Plain `go test ./...` skips the tests that need Postgres.

The deploy workflow (`.github/workflows/alchemy-gcp.yml`) runs the same checks
without `-race` before it deploys, so a failing test stops the deploy. Nothing
runs on feature branches or pull requests.
