# Server

`apps/go-api` is the API: one small Go server on Cloud Run behind API Gateway. It
starts in milliseconds, so it can sleep between requests. The code map and the
commands are in its [README](../apps/go-api/README.md); the routes, with their
inputs and answers, are in
[`api/openapi.yaml`](../apps/go-api/api/openapi.yaml). This page holds the rules
behind them.

## Who may call

| Kind of route | Needs                                                                       |
| ------------- | --------------------------------------------------------------------------- |
| Public        | Nothing. Identity headers are removed first, so nobody counts as signed in. |
| Signed in     | A Firebase account that is not banned                                       |
| Admin         | Also the `admin` role in Postgres                                           |

`internal/server/routes.go` says which is which, and a test fails when it differs
from `openapi.yaml`. The Gateway lets public routes through without a token and
checks it on the others; how is in [Firebase](firebase.md#topology).

The first call of a new Firebase account creates its `user` row. The link is
`(firebase, uid)` → `user.id`; accounts are never joined by email address.

Every route has its own request budget per minute: 100 for each signed-in user,
unless `routes.go` sets another number. Public routes count per address, and also
have a budget for everybody together. The counters are in memory, so with
two instances the real limit is up to twice as high.

## Plans and claims

Postgres decides: `user`, `user_entitlement`, `auth_identity`. Firebase custom
claims are a copy that lets the web app show the right buttons.

A change that affects them adds a row to `auth_claim_outbox` in the same
transaction. The server sends it to Firebase right after, and tries again on the
user's next `GET /api/sync/access` if that failed, waiting longer each time.
There is no timer, so nothing keeps the server or the database awake.

## Résumé credits

A plan sells **résumés held on the server at once**. One credit is one résumé:
deleting one frees its credit, and editing is always free. The rule is in
`internal/resumes`, worked out from the event log on each push, so there is no
counter to keep in step.

| `user_entitlement.tier` | Résumés |
| ----------------------- | ------- |
| `pro`, or no tier       | 20      |
| `max` (not sold yet)    | 40      |

- Only the `resume` collection counts. Bullets, skills and projects are a shared
  library and never use a credit.
- Over the limit, only the new résumé is refused (`RESUME_LIMIT`, not
  retryable); everything else in the batch is stored. The device keeps the
  résumé and parks its event in the dead letter.
- After a clean sync a device with parked résumés asks for the balance and sends
  the oldest ones that fit, so an upgrade or a delete is enough to continue.
- After a downgrade the user keeps and edits every résumé they hold, and can add
  one again once they are under the new limit.

## Managed sync

- `GET /api/sync/access` answers `{ allowed, reason, resumes: { used, limit } }`.
  Web and desktop ask once per 15-minute slot and send nothing when refused, so a
  refused outbox keeps its retry budget.
- `POST /api/sync/events` needs a verified email and an active premium
  entitlement. The owner is the caller, never a field in the body. Sending an
  event twice stores it once.
- `GET /api/sync/events?since=` stays open without a plan: users can always
  download their own data.

Locks, compaction and the log itself: [Event log](event-log.md).

## Waitlist

`POST /api/waitlist` is public and always answers `{ joined: true }`, so it
cannot be used to find out who signed up. Joining never links an account. A
signed-in user with a verified email claims their entry with
`POST /api/waitlist/claim`, which grants premium (`waitlist`, `pro`). The web
join form does that by itself for a signed-in user.

## Credit wallet

`/api/credits*` is the older monthly wallet, for premium accounts with a verified
email. A read grants the month's credits if they are missing: unused ones expire,
bonus credits stay. The ledger keys `monthly-grant:<user>:<month>` and
`monthly-expiry:<user>:<month>` make sure it happens once. Admins can grant and
correct credits. Nothing spends them yet.

## Admin

Users, waitlist, wallets, the event log and a table browser. Every change writes
one `admin action` line to the log: who, what and how it ended. Values typed into
a row are left out.

In the table browser:

- Tables that sync fills, and sync's own bookkeeping, are view-only: a change
  there would break sync or be overwritten by the next edit from a device.
- Columns that hold passwords, tokens, secrets or keys are masked and not
  searched.
- Primary keys, `updated_at` and binary columns cannot be edited.
- **Truncate** empties a table, or deletes its rows older than a date. The admin
  sees what would go and types the table's name; the server then counts again and
  checks everything itself. View-only tables are refused. So is a table that
  synced rows or assistant chats still point at, because Postgres would delete
  those with it. There is no undo: take a backup first.
