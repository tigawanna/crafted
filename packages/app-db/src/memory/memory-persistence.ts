/* Map-backed TanStack DB persistence: same adapter contract as SQLite, nothing written to disk. */
import type {
  PersistedCollectionPersistence,
  PersistedTx,
  PersistenceAdapter,
} from "@tanstack/db-sqlite-persistence-core";

type StoredRow = { key: string | number; value: Record<string, unknown>; metadata?: unknown };

type CollectionStore = {
  rows: Map<string, StoredRow>;
  metadata: Map<string, unknown>;
  position: { latestTerm: number; latestSeq: number; latestRowVersion: number };
};

function storageKey({ key }: { key: string | number }) {
  return `${typeof key}:${String(key)}`;
}

/**
 * In-memory {@link PersistedCollectionPersistence} for Storybook, tests, and
 * the desktop interim before the Go SQLite driver. `loadSubset` returns every
 * row; TanStack DB applies the query's filter and limit on top.
 */
export function createMemoryPersistence(): PersistedCollectionPersistence {
  const stores = new Map<string, CollectionStore>();

  function store({ collectionId }: { collectionId: string }) {
    let existing = stores.get(collectionId);
    if (!existing) {
      existing = {
        rows: new Map(),
        metadata: new Map(),
        position: { latestTerm: 0, latestSeq: 0, latestRowVersion: 0 },
      };
      stores.set(collectionId, existing);
    }
    return existing;
  }

  function snapshot({ collectionId }: { collectionId: string }) {
    return [...store({ collectionId }).rows.values()].map((row) => structuredClone(row));
  }

  function applyTx({ collectionId, tx }: { collectionId: string; tx: PersistedTx }) {
    const target = store({ collectionId });
    if (tx.truncate) target.rows.clear();
    for (const mutation of tx.mutations) {
      const id = storageKey({ key: mutation.key });
      if (mutation.type === "delete") {
        target.rows.delete(id);
        continue;
      }
      const previous = target.rows.get(id);
      const metadata =
        mutation.metadataChanged || mutation.metadata !== undefined
          ? mutation.metadata
          : previous?.metadata;
      target.rows.set(id, {
        key: mutation.key,
        value: structuredClone(mutation.value),
        metadata,
      });
    }
    for (const change of tx.rowMetadataMutations ?? []) {
      const row = target.rows.get(storageKey({ key: change.key }));
      if (row) row.metadata = change.type === "set" ? change.value : undefined;
    }
    for (const change of tx.collectionMetadataMutations ?? []) {
      if (change.type === "set") target.metadata.set(change.key, change.value);
      else target.metadata.delete(change.key);
    }
    target.position = {
      latestTerm: tx.term,
      latestSeq: tx.seq,
      latestRowVersion: tx.rowVersion,
    };
  }

  const adapter: PersistenceAdapter = {
    loadSubset: async (collectionId) => snapshot({ collectionId }),
    scanRows: async (collectionId) => snapshot({ collectionId }),
    applyCommittedTx: async (collectionId, tx) => applyTx({ collectionId, tx }),
    loadCollectionMetadata: async (collectionId) =>
      [...store({ collectionId }).metadata.entries()].map(([key, value]) => ({ key, value })),
    getStreamPosition: async (collectionId) => ({ ...store({ collectionId }).position }),
    ensureIndex: async () => {},
    markIndexRemoved: async () => {},
  };

  return { adapter };
}
