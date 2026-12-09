# store: the desktop's local database

`package store` is the Go side of the desktop app's data. It owns one SQLite
file (`$XDG_DATA_HOME/CraVfted/local.db`, `~/.local/share/...` on Linux),
runs the `event-sourced-go` engine on top of it, and exposes it to the React
frontend as a Wails service. The engine records every write as an event and
syncs those events with Nest at `/api/sync/events`.

The database engine is [Turso](https://docs.turso.tech/sdk/go/quickstart)
(`turso.tech/database/tursogo`, driver name `"turso"`): a Rust rewrite of
SQLite that reads and writes the same file format and adds vector functions.
The Go side calls it through `purego`, so the build needs no cgo. Turso treats
`WITHOUT ROWID` tables as experimental and refuses them; `event-sourced-go`
never creates them.

## Files

| File           | What it does                                                                               |
| -------------- | ------------------------------------------------------------------------------------------ |
| `types.go`     | Shapes that cross the Wails bridge as JSON (`CollectionSpec`, `Op`, `SyncSummary`).        |
| `service.go`   | `Service` struct, Wails lifecycle (`ServiceStartup` / `ServiceShutdown`), `Open`, `Apply`. |
| `open.go`      | Creates the SQLite file, schema and one JSON table per collection; starts the engine.      |
| `query.go`     | Reads: `Query`, `Count`, `Get`. These go straight to SQLite, never through the event log.  |
| `sync.go`      | `Sync`, `Status`, `History`, `Forget`, and post-sync maintenance (pruning).                |
| `autosync.go`  | Background sync loop, the sign-in gate, `SyncNow`.                                         |
| `transport.go` | HTTP transport to Nest, adding the Firebase ID token to every request.                     |
| `vectors.go`   | Embeddings: `PutEmbedding`, `Similar` (nearest rows), pruning of orphaned vectors.         |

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
  N["Nest<br/>/api/sync/events"]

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
  S->>E: openEngine: mkdir, open pool, ensure schema + tables
  S->>E: SubscribeChanges(emit)
  S->>E: StartAutoSync (only when a transport exists)
```

The engine is not opened at app start. The frontend calls `Open` with the
collection list from its own configs, so the TypeScript collection configs stay
the single source of truth for which tables exist. A second `Open` does nothing.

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

`Query`, `Count` and `Get` look up the collection's `es.JSONTable` and run
SQL on the connection pool directly. Reads never touch the event log.
SQLite runs in WAL mode, so reads don't wait for a write in progress.
The frontend validates every returned row with the Zod schemas in
`@repo/app-db`, so no Go struct per collection is needed.

## 4. Similar rows (vectors)

Embeddings are derived data: the vector for a row is computed from the row,
so it stays on the device. It lives in its own table, `store_embeddings`
(`collection_id`, `row_key`, `dims`, `embedding BLOB`), outside the event log,
and never syncs. Each device builds its own vectors from the rows it has.

```mermaid
sequenceDiagram
  participant F as Frontend
  participant S as store.Service
  participant DB as Turso

  Note over F: an embedding model (local or server)<br/>turns row text into number[]
  F->>S: PutEmbedding(collection, key, vector)
  S->>DB: upsert vector32('[...]') into store_embeddings
  F->>S: Similar(collection, queryVector, limit)
  S->>DB: JOIN collection table, ORDER BY vector_distance_cos
  DB-->>S: key, payload, distance (nearest first)
  S-->>F: Match[] {key, distance, row}
```

- The store doesn't create embeddings; the caller sends the numbers.
- The JOIN drops vectors whose row was deleted. `maintain` removes them later.
- `dims` keeps vectors of different lengths apart (after a model change, for
  example). Turso fails the whole query if lengths are mixed.
- Search is a full scan of one collection, with no vector index. That's
  milliseconds for the few thousand rows a desktop holds.

## 5. Syncing

A sync run pushes outbox events to Nest, then pulls events from other devices
into the inbox and applies them. Pulled rows emit `store:changed` the same
way local writes do.

Three things can start a run:

| Trigger                     | Path                                                                   |
| --------------------------- | ---------------------------------------------------------------------- |
| Local write                 | auto-sync loop sees new pending events, waits 250 ms (debounce), runs. |
| Every 2 minutes             | auto-sync loop's ticker (catches remote edits).                        |
| "Sync now" / just signed in | `SyncNow` → joins the auto-sync loop's next run.                       |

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
