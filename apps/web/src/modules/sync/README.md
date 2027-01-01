# Sync (web client)

The browser side of managed sync. The server side is
`apps/go-api/internal/events/`, the shared planners are `@repo/isomorphic/sync/`, and
the contract is [docs/event-log.md](../../../../../docs/event-log.md). The
browser database in `data-access-layer/event-sourced/` wires these in;
background sync runs on the engine's `startAutoSync` with the shared UTC slot
(`data-access-layer/event-sourced/sync/background-sync.ts`).

```
sync/
├── shared/      # re-exports of @repo/isomorphic/sync planners, plus their tests
└── client/      # this device's sync against Nest
    ├── access/      # sync preflight (GET /api/sync/access)
    └── compaction/  # client compaction proposal (still a stub)
```

## `shared/`

Each file re-exports `@repo/isomorphic/sync/*`; the tests next to them run the
planners from the web side.

| File                       | Entrypoint                | Purpose                                                                                                        |
| -------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `squash-plan.ts`           | `planSquash`              | Which log events a newer event for the same row supersedes. `planRestore` inverts one.                         |
| `compact-plan.ts`          | `planCompaction`          | Which unreferenced or duplicate library rows become compaction ops.                                            |
| `compaction-protocol.ts`   | `compactionEvents`        | Proposal schema and the accept-or-stale rule: the server appends only if the log has not moved past `baseSeq`. |
| `projection-constraint.ts` | `uniqueConstraintColumns` | Parses unique and foreign-key errors from projection writes.                                                   |
| `sync-reset.ts`            | `userBackendId`           | Marker that makes devices resync from zero after a log rebuild.                                                |

## `client/`

| File                            | Entrypoint                              | Purpose                                                                                   |
| ------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------- |
| `sync-jwt.ts`                   | `getSyncAccessToken`, `syncAuthHeaders` | Firebase ID token for sync requests, cached per user until near expiry.                   |
| `sync-transport.ts`             | `createCookieSyncTransport`             | Push and pull over `/api/sync/events` with a Bearer token (no cookies, despite the name). |
| `sync-slot.ts`                  | `SYNC_SLOT`, `nextSlotAt`               | The 15-minute UTC slot every device shares, with 0–30 s jitter.                           |
| `access/sync-access.ts`         | `ensureSyncAllowed`                     | Asks `/api/sync/access` once per slot; refuses locally with the reason.                   |
| `sync-progress.ts`              | `useSyncTransferProgress`               | Upload and download counters for the sync UI.                                             |
| `sync-push-tuning.ts`           | `installSyncPushTuning`                 | Shrinks the push batch after HTTP 413. Stored on the device only.                         |
| `stale-replay-guard.ts`         | `installStaleReplayGuard`               | Drops a replayed event when the local row is newer.                                       |
| `use-sync-status.ts`            | `useEventSourcedSyncStatus`             | Live sync status for the open database.                                                   |
| `compaction/sync-compaction.ts` | `compactOnClient`                       | Called after a successful sync. Empty: no device proposes compactions yet.                |
