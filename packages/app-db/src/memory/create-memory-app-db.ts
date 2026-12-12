/* Opens an `AppDb` held entirely in memory, optionally seeded as if pulled from a server. */
import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/db-sqlite-persistence-core";
import {
  createEventSourcedDB,
  createMockSyncBackend,
  type InferState,
} from "event-sourced-collection";
import { appCollectionConfigs } from "../collections/configs";
import type { AppCollectionDefs, AppCollectionName, EventSourcedAppDb } from "../collections/types";
import { createMemoryPersistence } from "./memory-persistence";

/** Rows per collection to load before the DB is handed out. */
export type MemorySeed = {
  [K in AppCollectionName]?: ReadonlyArray<InferState<AppCollectionDefs[K]>>;
};

/**
 * Memory-backed {@link AppDb}. Seed rows are pushed through a mock sync
 * backend and pulled once, so they arrive as synced server rows (no pending
 * outbox). Sync is disabled afterwards; writes stay local to this instance.
 */
export async function createMemoryAppDb({
  seed,
  clientId = "memory",
}: { seed?: MemorySeed; clientId?: string } = {}): Promise<EventSourcedAppDb> {
  const backend = createMockSyncBackend({ backendId: `memory-${clientId}` });
  for (const [collectionId, rows] of Object.entries(seed ?? {})) {
    for (const row of rows ?? []) {
      backend.seed({ collectionId, key: row.id, payload: { ...row } });
    }
  }

  const db = await createEventSourcedDB<AppCollectionDefs>({
    clientId,
    schemaVersion: 1,
    eventSchemaVersion: 1,
    syncEnabled: false,
    recordLocalEchoes: false,
    sync: backend,
    collections: appCollectionConfigs,
    persistence: createMemoryPersistence(),
    createCollection,
    persistedCollectionOptions,
  });

  if (seed) {
    await db.setSyncEnabled(true);
    await db.sync();
    await db.setSyncEnabled(false);
  }
  return db;
}
