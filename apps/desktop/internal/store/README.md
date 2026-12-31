# store: the desktop's local database

`package store` is the Go side of the desktop app's data. It owns one SQLite
file (`$XDG_DATA_HOME/CraVfted/local.db`, `~/.local/share/...` on Linux),
runs the `event-sourced-go` engine on top of it, and exposes it to the React
frontend as a Wails service. The engine records every write as an event and
syncs those events with the server at `/api/sync/events`.

The database driver is [liustack/sqlite](https://github.com/liustack/sqlite):
SQLite in pure Go (no cgo), opened in `open.go` with `vec.Option()` so every
connection has the `ext/vec` vector functions. It defaults to WAL,
`BEGIN IMMEDIATE` and a 5 s `busy_timeout`. Decision D5a in
[`docs/desktop.md`](../../../../docs/desktop.md#decisions)
says why it replaced Turso.

## Files

| File                  | What it does                                                                                                     |
| --------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `types.go`            | Bridge shapes (`CollectionSpec`, `Op`, `SyncSummary`) and `store:*` event names.                                 |
| `service.go`          | `Service` struct, Wails lifecycle (`ServiceStartup` / `ServiceShutdown`), `Open`, `Apply`.                       |
| `open.go`             | Opens the file, runs `tables` migrations, picks a table per collection, starts the engine.                       |
| `query.go`            | Reads: `Query`, `Count`, `Get`. These go straight to SQLite, never through the event log.                        |
| `concrete.go`         | `builder`: the dbx query builder for concrete, feature-specific reads (see section 3).                           |
| `sync.go`             | `Sync`, `Status`, `History`, `Forget`, and post-sync maintenance (pruning).                                      |
| `autosync.go`         | Background sync loop, the sign-in gate, `SyncNow`.                                                               |
| `deadletter.go`       | `DeadLetters`, `RetryDeadLetter`, `DiscardDeadLetter` for the events page.                                       |
| `transport.go`        | HTTP transport to the server, adding the Firebase ID token to every request.                                           |
| `target.go`           | Per-request server choice (official or custom), URL check, keychain token store.                                 |
| `owner.go`            | Fills an empty `userId` with the signed-in uid on pushed events (wire copy only).                                |
| `target_store.go`     | `SyncTarget`: the saved custom URL (`desktop_sync_target`) and token.                                            |
| `target_switch.go`    | `SetSyncTarget`: backup, quiet reset, re-insert, so the library moves servers.                                   |
| `reset.go`            | `ResetLocalData` (no events) and `DiscardPending` (drop unpushed events).                                        |
| `vectors.go`          | Embeddings: `PutEmbedding`, `Similar` (nearest rows), pruning of orphaned vectors.                               |
| `embedding_index.go`  | Index state the embeddings indexer reads and writes (package-level, not bound).                                  |
| `embedding_browse.go` | Stored-vectors reads: page, count per model, drop one model's vectors.                                           |
| `access.go`           | Sync preflight: `GET /api/sync/access` once per slot, gating auto-sync.                                          |
| `schedule.go`         | `SyncSchedule`: slot length so the events page can count down to the next sync.                                  |
| `external.go`         | Polls the outbox for events another process wrote (headless `cravfted mcp`) and replays them as `store:changed`. |
| `collections.go`      | `CollectionNames`, `AppCollectionSpecs`: the store opens at startup, before any window.                          |

### `tables/`: the schema

The SQL schema is generated, never written in Go. `packages/db/src/sqlite/desktop.ts`
re-exports the synced Drizzle tables keyed by collection id; `task generate:schema`
writes `tables/migrations/` (drizzle-kit) and `tables/manifest.json` (payload field
→ column → kind). Go embeds both. The same command writes `models/models_gen.go`:
one Go row struct per table (`db` and `json` tags) plus a `<Name>Cols` value with
its column names. `models/json.go` is the hand-written `JSONText` type for JSON
columns.

| File            | What it does                                                                                |
| --------------- | ------------------------------------------------------------------------------------------- |
| `local.sql`     | Desktop-only tables (migration ledger, `store_embeddings`). Runs on every start.            |
| `migrations/`   | drizzle-kit output. Each journal entry runs once, in a transaction, recorded in the ledger. |
| `manifest.json` | Field → column map and kinds (`json`, `boolean`, ...) that SQL types can't express.         |
| `catalog.go`    | Embeds the files, parses the manifest, builds a `Table` per collection.                     |
| `migrate.go`    | Runs `local.sql` and pending migrations; refuses a file from the old JSON layout.           |
| `table.go`      | `Table`: one collection's typed table, its fixed SQL.                                       |
| `rows.go`       | The `es.RowStore` methods (`Get`, `Put`, `Delete`) and `es.KeyLister`.                      |
| `compile.go`    | Compiles an `es.Query` filter to SQL over real columns (dotted paths reach into JSON).      |
| `query.go`      | `Query` / `Count`: ordering, paging, scanning.                                              |

A collection without a Drizzle table (only `settings`) gets an `es.JSONTable`
(one JSON document per row) instead. Foreign keys are off: the Drizzle tables
reference a `user` table the desktop doesn't have, and cascades would delete
rows without writing events. The event log is the integrity authority.

## Who calls what

```mermaid
flowchart LR
  subgraph Frontend["React frontend (TypeScript)"]
    SC["store-client.ts<br/>goStoreClient"]
  end
  subgraph Go["Go process"]
    B["Wails bindings<br/>(generated)"]
    S["store.Service"]
    E["es.Engine"]
    T["HTTPTransport"]
    A["auth.Service"]
  end
  DB[("SQLite<br/>local.db")]
  N["Go server<br/>/api/sync/events"]

  SC -- "Store.Open / Query / Apply ..." --> B --> S
  S -- "reads (pool)" --> DB
  S -- "writes, sync" --> E --> DB
  E -- push / pull --> T --> N
  T -- "GetIdToken()" --> A
  E -- "es.Change" --> S -- "store:changed event" --> SC
```

`main.go` wires it together: it builds the `Service` with a transport whose
token comes from `auth.Service`, and calls `SetSyncGate` so background sync
only runs while the user is signed in.

## 1. Startup

```mermaid
sequenceDiagram
  participant M as main.go
  participant W as Wails
  participant F as Frontend
  participant S as store.Service
  participant E as es.Engine

  M->>S: NewService(path, transport, logger)
  M->>S: SetSyncGate(signed-in check)
  W->>S: ServiceStartup() (sets up the emit callback)
  F->>S: Open(collection specs)
  S->>E: openEngine: mkdir, open pool, es schema, tables.Migrate
  S->>E: SubscribeChanges(emit)
  S->>E: StartAutoSync (only when a transport exists)
```

The engine is not opened at app start. The frontend calls `Open` with the
collection list from its own configs. Each id maps to its typed table from the
manifest, or to a JSON table when the manifest has none. A second `Open` does nothing.

## 2. Writing data

```mermaid
sequenceDiagram
  participant F as Frontend
  participant S as Service.Apply
  participant E as es.Engine
  participant DB as SQLite

  F->>S: Apply([{type, collection, key, row}, ...])
  S->>E: engine.Write(func(w) {...})
  loop each op
    S->>E: w.Insert / w.Update / w.Delete
  end
  E->>DB: one transaction: rows + outbox events
  E-->>S: es.Change per touched row
  S-->>F: "store:changed" event
```

- The whole batch is one transaction. If any op fails, none of them land.
- Each touched row nets to one event. Insert then delete in one batch nets to nothing.
- `LocalOnly` collections (such as `settings`) store rows but write no events, so they never sync.

## 3. Reading data

`Query`, `Count` and `Get` look up the collection's table (`tables.Table`, or
`es.JSONTable` for `settings`) and run SQL on the connection pool directly.
Filters and sorts hit real columns, so the Drizzle indexes apply. Reads never
touch the event log.
SQLite runs in WAL mode, so reads don't wait for a write in progress.
The frontend validates every returned row with the Zod schemas in
`@repo/app-db`, so the generic reads need no Go struct per collection.

**Generic vs concrete.** `Query` / `Count` / `Get` are the generic accessor:
collection name in, payload maps out, SQL built at run time. Keep them for code
that treats every collection alike (sync, the frontend's collection access).
A read specific to one feature (a join, an aggregate, a report) is written
concretely: a named function that builds the query with
[`pocketbase/dbx`](https://github.com/pocketbase/dbx) (`s.builder(ctx)`) and
scans into the generated `models` structs, using `models.<Name>Cols` for column
names. A renamed or dropped column then fails the Go build, not a query. These
are reads only: writes always go through `Apply` so they become events.
`concrete.go` has an example; `concrete_test.go` checks it on liustack.

## 4. Similar rows (vectors)

Embeddings are derived data: the vector for a row is computed from the row,
so it stays on the device. It lives in its own table, `store_embeddings`
(`collection_id`, `row_key`, `dims`, `embedding BLOB`; created by
`tables/local.sql`), outside the event log, and never syncs. Each device builds
its own vectors from the rows it has. The typed tables' own `embedding` column
is unused: the manifest marks the field derived, so writes drop it.

```mermaid
sequenceDiagram
  participant F as Frontend
  participant S as store.Service
  participant DB as SQLite (liustack)

  Note over F: an embedding model (local or server)<br/>turns row text into number[]
  F->>S: PutEmbedding(collection, key, vector)
  S->>DB: upsert vec_f32('[...]') into store_embeddings
  F->>S: Similar(collection, queryVector, limit)
  S->>DB: JOIN collection table, ORDER BY vec_distance_cosine
  DB-->>S: key, row columns, distance (nearest first)
  S-->>F: Match[] {key, distance, row}
```

- The store doesn't create embeddings; the caller sends the numbers.
- The JOIN drops vectors whose row was deleted. `maintain` removes them later.
- `dims` keeps vectors of different lengths apart (after a model change, for
  example), so a query never compares vectors of different lengths.
- Only typed collections can be searched (not the `settings` JSON table).
- Search is a full scan of one collection, with no vector index. That's
  milliseconds for the few thousand rows a desktop holds.

## 5. Syncing

A sync run pushes outbox events to the server, then pulls events from other devices
into the inbox and applies them. Pulled rows emit `store:changed` the same
way local writes do.

Three things can start a run. A local write waits for the next slot.

| Trigger                     | Path                                                                  |
| --------------------------- | --------------------------------------------------------------------- |
| App start                   | the auto-sync loop's first run, once the sign-in gate is open.        |
| :00, :15, :30, :45 UTC      | auto-sync loop's aligned slots, 0–30 s jitter (catches remote edits). |
| "Sync now" / just signed in | `SyncNow` → joins the auto-sync loop's next run.                      |

Two separate switches have to be on:

1. **The gate** (`SetSyncGate`): is the user signed in? If not, the loop skips the run.
2. **The managed-sync preference** (`SetSyncEnabled`, stored in the database): does the
   user want sync at all? The engine checks this itself.

After every clean run, `onSyncComplete` starts `maintain` in a goroutine.
It deletes synced events older than 7 days (the server keeps its copy),
drops row-version watermarks for deleted rows, and deletes orphaned
embeddings. The goroutine is counted in a `sync.WaitGroup` (`s.background`)
so shutdown can wait for it.

## 6. Shutdown

`ServiceShutdown` marks the service closed and swaps `s.db` to `nil` under the
lock. It then releases the lock, stops auto-sync, waits for running
maintenance (`s.background.Wait()`), and only then closes the database. The order matters: the auto-sync goroutine calls back into the
service (`gateOpen`, `onSyncComplete` → `current`), and those calls take the
same lock. If shutdown held the lock while waiting for that goroutine, each
would wait for the other forever. `shutdown_test.go` covers this.

## Concurrency rules in this package

- `s.mu` guards `db`, `unsub`, `closed` and `canSync`. Read them through
  `current()` / `gateOpen()`, which hold the lock only briefly.
- Every goroutine the service starts is counted in `s.background`. Start it
  with `s.background.Go(...)` while holding `s.mu` and after checking
  `s.db != nil`. Shutdown clears `s.db` before it calls `Wait`, so no goroutine
  can start after `Wait` has returned.
- Never call code you don't own (callbacks, engine methods that wait) while
  holding `s.mu`. Copy what you need, unlock, then call.
- Run tests with the race detector: `go test -race ./store`.
