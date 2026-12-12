/* Creates the browser event-sourced DB: collections, OPFS SQLite persistence, sync transport and guards. */
import { BasicIndex, type Collection } from "@tanstack/db";
import { createBrowserEventSourcedDB } from "event-sourced-collection/browser";
import { appCollectionConfigs } from "@repo/app-db/collections/configs";
import type { AppCollectionDefs, EventSourcedAppDb as AppDb } from "@repo/app-db/collections/types";
import type { SyncResult, SyncTrigger } from "event-sourced-collection";
import type {
  BrowserWASQLitePersistenceOptions,
  OpenBrowserWASQLiteOPFSDatabaseOptions,
} from "@tanstack/browser-db-sqlite-persistence";
import { withOpfsBusyRetry } from "./recovery/opfs-recovery";
import { installStaleReplayGuard } from "@/modules/sync/client/stale-replay-guard";
import { installSyncPushTuning } from "@/modules/sync/client/sync-push-tuning";
import { createCookieSyncTransport } from "@/modules/sync/client/sync-transport";

export { appCollectionConfigs };
export type { AppCollectionDefs };
/** Web's database is the full engine; it also satisfies the shared `AppDb` contract. */
export type { AppDb };

type SyncCompleteListener = (context: { trigger: SyncTrigger; result: SyncResult }) => void;
const syncCompleteListeners = new Set<SyncCompleteListener>();

/**
 * Runs after every finished sync, whatever started it (slot, "Sync now", the
 * first run). The engine calls it before `sync()` resolves, inside its sync
 * lock, so listeners must only schedule work, never await it.
 */
export function subscribeSyncComplete(listener: SyncCompleteListener) {
  syncCompleteListeners.add(listener);
  return () => {
    syncCompleteListeners.delete(listener);
  };
}

const {
  ensureDb: ensureDbInner,
  db,
  close: closeInner,
} = createBrowserEventSourcedDB<AppCollectionDefs>({
  databaseName: "agentic-json-resume.sqlite",
  // debug: import.meta.env.DEV,
  debug: false,
  schemaVersion: 1,
  eventSchemaVersion: 1,
  syncEnabled: true,
  recordLocalEchoes: false,
  sync: createCookieSyncTransport(),
  syncPreset: "vercel",
  // A rebuilt server log has no delete events for rows it dropped, so a device
  // must start from an empty database rather than requeue its old outbox.
  // `runManagedSync` wipes and reloads on BackendMismatchError.
  backendMismatch: "fail",
  collections: appCollectionConfigs,
  hooks: {
    onSyncComplete: (context) => {
      for (const listener of syncCompleteListeners) listener(context);
    },
  },

  modules: async () => {
    const { createCollection } = await import("@tanstack/db");
    const {
      BrowserCollectionCoordinator,
      createBrowserWASQLitePersistence,
      openBrowserWASQLiteOPFSDatabase,
      persistedCollectionOptions,
    } = await import("@tanstack/browser-db-sqlite-persistence");

    return {
      createCollection,
      BrowserCollectionCoordinator,
      // Local-only collections default to `sync-absent-error`, which retries
      // forever if OPFS still has a leftover schema version (e.g. `job` from a
      // global schemaVersion bump). Reset the mismatched collection only.
      createBrowserWASQLitePersistence: (options: BrowserWASQLitePersistenceOptions) =>
        createBrowserWASQLitePersistence({
          ...options,
          schemaMismatchPolicy: "reset",
        }),
      openBrowserWASQLiteOPFSDatabase: (options: OpenBrowserWASQLiteOPFSDatabaseOptions) =>
        withOpfsBusyRetry(() => openBrowserWASQLiteOPFSDatabase(options)),
      persistedCollectionOptions,
    };
  },
});

/**
 * Built-in outbox/inbox/deadletter collections are not configurable via the
 * registry `indexes` option. Register the fields used by Events page
 * `orderBy` + `limit` queries, and re-apply after SQLite hydration.
 */
function ensureNamedIndexes<T extends object>(
  collection: Collection<T, string>,
  indexes: Array<{
    name: string;
    select: Parameters<Collection<T, string>["createIndex"]>[0];
  }>,
) {
  const register = () => {
    const names = new Set(collection.getIndexMetadata().map((meta) => meta.name));
    for (const index of indexes) {
      if (names.has(index.name)) continue;
      collection.createIndex(index.select, { name: index.name, indexType: BasicIndex });
      names.add(index.name);
    }
  };
  register();
  collection.on("status:ready", register);
}

let metaQueueIndexesApplied = false;

function ensureMetaQueueIndexes(database: AppDb) {
  if (metaQueueIndexesApplied) return;
  metaQueueIndexesApplied = true;

  ensureNamedIndexes(database.collections.outbox, [
    { name: "by-local-seq", select: (row) => row.localSeq },
    { name: "by-timestamp", select: (row) => row.timestamp },
    { name: "by-type", select: (row) => row.type },
    { name: "by-collection", select: (row) => row.collectionId },
    { name: "by-sync", select: (row) => row.sync },
  ]);

  ensureNamedIndexes(database.collections.inbox, [
    { name: "by-global-seq", select: (row) => row.globalSeq },
    { name: "by-timestamp", select: (row) => row.timestamp },
    { name: "by-type", select: (row) => row.type },
    { name: "by-collection", select: (row) => row.collectionId },
    { name: "by-sync", select: (row) => row.sync },
  ]);

  ensureNamedIndexes(database.collections.deadletter, [
    { name: "by-failed-at", select: (row) => row.failedAt },
    { name: "by-collection", select: (row) => row.collectionId },
    { name: "by-type", select: (row) => row.type },
    { name: "by-reason", select: (row) => row.reason },
  ]);
}

async function ensureDb() {
  const database = await ensureDbInner();
  ensureMetaQueueIndexes(database);
  installStaleReplayGuard(database);
  installSyncPushTuning(database);
  return database;
}

const beforeCloseListeners = new Set<() => void>();
let dbClosing = false;

/** True once `close()` has started and the exported `db` proxy is about to go dead. */
export function isDbClosing() {
  return dbClosing;
}

/** Runs synchronously before the singleton proxy is cleared. */
export function subscribeBeforeDbClose(listener: () => void) {
  beforeCloseListeners.add(listener);
  return () => {
    beforeCloseListeners.delete(listener);
  };
}

async function close() {
  dbClosing = true;
  for (const listener of beforeCloseListeners) listener();
  await closeInner();
}

export { close, db, ensureDb };
export * from "./schemas";
