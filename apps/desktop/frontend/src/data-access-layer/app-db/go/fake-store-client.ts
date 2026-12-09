/* In-memory StoreClient for bridge tests: records calls and evaluates the
   subset of filters the tests use. */
import type { AppCollectionName, AppRow } from "@repo/app-db/collections/types";
import type { StoreChange, StoreClient, StoreFilter, StoreOp, StoreQuery } from "./store-client";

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

export function createFakeStoreClient({ seed = {} }: { seed?: Record<string, Row[]> } = {}) {
  const tables = new Map<string, Map<string, Row>>();
  for (const [name, rows] of Object.entries(seed)) {
    tables.set(name, new Map(rows.map((row) => [String(row.id), row])));
  }
  const listeners = new Set<(change: StoreChange) => void>();
  const calls = {
    queries: [] as Array<{ collection: string; query: StoreQuery }>,
    applied: [] as StoreOp[][],
    forgotten: [] as string[][],
    syncEnabled: [] as boolean[],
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
    status: async () =>
      ({
        isSyncing: false,
        isSynced: true,
        pendingCount: 0,
        failedCount: 0,
        deadLetterCount: 0,
        lastSyncAt: null,
        lastError: null,
      }) as never,
    onChange: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };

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

  return { client, calls, remoteWrite };
}
