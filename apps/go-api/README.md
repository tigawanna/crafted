# Server (`apps/go-api`)

The API, as one small Go program. Cloud Run can stop it when nobody uses the app
and start it again in milliseconds. The folder is called `sync` because that is
where it began. The rules behind the routes are in
[Server](../../docs/server.md).

| Routes                                 | For                                      |
| -------------------------------------- | ---------------------------------------- |
| `/api/sync/access`, `/api/sync/events` | May I sync, push, pull                   |
| `/api/auth/desktop/*`                  | Desktop sign-in                          |
| `/api/waitlist*`                       | Join and claim                           |
| `/api/public-resumes*`                 | Shared résumés                           |
| `/api/credits*`                        | The monthly wallet                       |
| `/api/admin/*`                         | Users, waitlist, wallets, events, tables |
| `/health`, `/ready`                    | Process is up; database answers          |

`go run . compact` runs the weekly job instead of the server
([Event log](../../docs/event-log.md)).

## Add or change a route

1. Add a line to `internal/server/routes.go` and its handler next to it.
2. Describe it in `api/openapi.yaml`. A test fails when the two differ.
3. Add the path to `SYNC_SERVER_PATHS` in
   `infra/gcp/src/gateway/openapi/policy.ts`, until Nest is gone. Without it the
   Gateway still sends the path to Nest.
4. `pnpm --dir apps/web gen:api` updates the web client.

A public handler must not try to find out who is calling: identity headers are
removed before it runs, because on a public path the Gateway passes on whatever
the caller wrote.

## Where things are

| Folder                                 | Job                                                          |
| -------------------------------------- | ------------------------------------------------------------ |
| `main.go`                              | Start, listen, stop cleanly; `compact`                       |
| `internal/server`                      | Routes, who may call them, rate limits, CORS                 |
| `internal/auth`                        | Who is calling: Gateway hop, or a Firebase token locally     |
| `internal/account`                     | The app user behind that identity, and whether they may sync |
| `internal/events`, `internal/resumes`  | Push and pull; which résumés a user holds and may add        |
| `internal/compaction`                  | Which old events may go. The only code that deletes them     |
| `internal/firebase`, `internal/claims` | Calls to Google; sending custom claims                       |
| `internal/handoff`                     | Desktop sign-in codes                                        |
| `internal/waitlist`, `internal/wallet` | Waitlist; monthly credits                                    |
| `internal/publicresumes`               | Shared résumés                                               |
| `internal/admin`, `internal/stats`     | Users, events and tables for admins; counts                  |
| `internal/problem`, `internal/paging`  | Errors with a status; page numbers                           |
| `internal/models`                      | Structs and column names, generated from Drizzle             |
| `internal/database`, `internal/config` | Opens Postgres; settings                                     |

## Database rules

- Queries use [`dbx`](https://github.com/pocketbase/dbx), like the desktop app.
  Raw SQL goes through dbx's `NewQuery(...).Bind(...)`, and only where the
  builder cannot say it, such as recursive queries, advisory locks and bulk
  inserts.
- Drizzle owns the tables. This server never creates or changes one. After
  changing a table it uses, run `pnpm --filter @repo/db db:generate:sync` and
  commit `internal/models/models_gen.go`; a renamed column then fails the build.
- Push, compaction and admin row edits take the same two locks
  ([Event log](../../docs/event-log.md#2-pessimistic-locks)).

## Run and test

```bash
cp .env.example .env
```

```bash
sh scripts/dev.sh
```

An old `apps/nest/.env` works as it is. `pnpm dev` starts this server with the web
app.

```bash
go vet ./... && sh scripts/test-e2e.sh -race
```

`test-e2e.sh` starts a throwaway PGBoxDB database and applies the real Drizzle
migrations. Plain `go test ./...` skips the tests that need Postgres. Tests refuse
any Postgres that is not on this computer, whatever `POSTGRES_URL` says.

Two more try to break the server. They are not part of the deploy check:

```bash
sh scripts/fuzz.sh 30s
```

```bash
sh scripts/stress.sh
```

`fuzz.sh` makes up input, for the given time per target. What breaks the server is
saved in `testdata/fuzz` and fails every test run until it is fixed. `stress.sh`
starts the real server with production's settings and sends 10,000 requests at
once, in six ways. It takes about two to three minutes.

The deploy workflow (`.github/workflows/alchemy-gcp.yml`) runs the same checks
without `-race` before it deploys, so a failing test stops the deploy. Nothing
runs on feature branches or pull requests.
