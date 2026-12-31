/* In-memory StoreClient for bridge tests: records calls and evaluates the
   subset of filters the tests use. */
import type { AppCollectionName, AppRow } from "@repo/app-db/collections/types";
import type {
  StoreChange,
  StoreClient,
  StoreDeadLetter,
  StoreFilter,
  StoreOp,
  StoreQuery,
  StoreSyncStatus,
} from "./store-client";

type Row = Record<string, unknown>;

function matches(row: Row, filter: StoreFilter | null | undefined): boolean {
  if (!filter) return true;
  if (filter.and) return filter.and.every((part) => matches(row, part));
  if (filter.or) return filter.or.some((part) => matches(row, part));
  if (filter.not) return !matches(row, filter.not);
  const value = row[filter.field ?? ""];
  switch (filter.op) {
    case "eq":
      return value === filter.value;
    case "gt":
      return Number(value) > Number(filter.value);
    case "in":
      return Array.isArray(filter.value) && filter.value.includes(value);
    default:
      return true;
  }
}

const idleStatus: StoreSyncStatus = {
  isSyncing: false,
  isSynced: true,
  pendingCount: 0,
  failedCount: 0,
  deadLetterCount: 0,
  pullCursor: 0,
  backendId: null,
  lastSyncAt: null,
  lastError: null,
};

export function createFakeStoreClient({
  seed = {},
  deadLetters = [],
}: { seed?: Record<string, Row[]>; deadLetters?: StoreDeadLetter[] } = {}) {
  const tables = new Map<string, Map<string, Row>>();
  for (const [name, rows] of Object.entries(seed)) {
    tables.set(name, new Map(rows.map((row) => [String(row.id), row])));
  }
  const listeners = new Set<(change: StoreChange) => void>();
  const statusListeners = new Set<(status: StoreSyncStatus) => void>();
  let letters = [...deadLetters];
  const calls = {
    queries: [] as Array<{ collection: string; query: StoreQuery }>,
    applied: [] as StoreOp[][],
    forgotten: [] as string[][],
    syncEnabled: [] as boolean[],
    discarded: [] as string[],
    discardedPending: [] as string[][],
    resets: 0,
    syncs: 0,
  };
  const table = (name: string) =>
    tables.get(name) ?? tables.set(name, new Map()).get(name) ?? new Map<string, Row>();

  function emit(change: StoreChange) {
    for (const listener of listeners) listener(change);
  }

  const client: StoreClient = {
    open: async () => {},
    query: async <K extends AppCollectionName>(collection: K, query: StoreQuery = {}) => {
      calls.queries.push({ collection, query });
      return [...table(collection).values()].filter((row) =>
        matches(row, query.where),
      ) as AppRow<K>[];
    },
    count: async (collection) => table(collection).size,
    get: async <K extends AppCollectionName>(collection: K, key: string) =>
      (table(collection).get(key) ?? null) as AppRow<K> | null,
    apply: async (ops) => {
      calls.applied.push(ops);
      for (const op of ops) {
        const rows = table(op.collection);
        if (op.type === "delete") rows.delete(op.key);
        else rows.set(op.key, { ...rows.get(op.key), ...op.row });
      }
    },
    history: async () => ({ outbox: [], inbox: [] }),
    forget: async (eventIds) => {
      calls.forgotten.push(eventIds);
      return { outbox: eventIds.length, inbox: 0, skipped: 0 };
    },
    setSyncEnabled: async (enabled) => {
      calls.syncEnabled.push(enabled);
    },
    syncNow: async () => {
      calls.syncs += 1;
      return { pushed: 0, pulled: 0, deferred: false, errors: [] };
    },
    status: async () => ({ ...idleStatus, deadLetterCount: letters.length }),
    deadLetters: async () => letters,
    retryDeadLetter: async () => 0,
    discardDeadLetter: async (eventId = "") => {
      const before = letters.length;
      letters = eventId ? letters.filter((entry) => entry.eventId !== eventId) : [];
      calls.discarded.push(eventId);
      return before - letters.length;
    },
    discardPending: async (eventIds = []) => {
      calls.discardedPending.push(eventIds);
      return eventIds.length;
    },
    resetLocalData: async () => {
      calls.resets += 1;
      let removedRows = 0;
      for (const [name, rows] of tables) {
        if (name === "settings") continue;
        removedRows += rows.size;
        rows.clear();
        emit({ collection: name, type: "reset", key: "", origin: "local", eventId: "" });
      }
      return { removedRows, discardedPending: 0, clientId: "fake-client" };
    },
    syncTarget: async () => ({
      url: "",
      custom: false,
      hasToken: false,
      forwardAuth: false,
      defaultUrl: "http://localhost:5040/api/sync/events",
    }),
    setSyncTarget: async () => ({ uploaded: 0, backupPath: "" }),
    syncSchedule: async () => ({
      slotSeconds: 900,
      jitterSeconds: 30,
      active: false,
      paused: "",
      resumes: null,
    }),
    onChange: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    onStatus: (listener) => {
      statusListeners.add(listener);
      return () => statusListeners.delete(listener);
    },
  };

  /** Simulates the Go store emitting store:status (a push landed, an event failed). */
  function emitStatus() {
    for (const listener of statusListeners) listener(idleStatus);
  }

  /** Simulates a row written by sync (another device) and the store:changed event. */
  function remoteWrite({
    collection,
    row,
    remove = false,
  }: {
    collection: string;
    row: Row;
    remove?: boolean;
  }) {
    const key = String(row.id);
    if (remove) table(collection).delete(key);
    else table(collection).set(key, row);
    emit({
      collection,
      type: remove ? "delete" : "update",
      key,
      origin: "remote",
      eventId: `e-${key}`,
    });
  }

  return { client, calls, remoteWrite, emitStatus };
}
