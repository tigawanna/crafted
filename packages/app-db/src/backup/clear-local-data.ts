/* Resets this device's library without telling the account: no delete events. */
import type { AppDb } from "../collections/types";
import { type UserCollectionId, userCollectionIds } from "./local-backup";

export type ClearLocalDataStats = {
  /** Library rows dropped from this device. */
  removed: number;
  /** Unpushed changes thrown away instead of being sent. */
  discardedPending: number;
};

type KeyedCollection = { keys: () => IterableIterator<string | number> };

/** Settings hold device preferences (AI provider, sync toggle), not library data. */
const keptCollections = new Set<UserCollectionId>(["settings"]);

function keyedCollection(db: AppDb, id: UserCollectionId): KeyedCollection {
  return db.collections[id];
}

/**
 * Drops every synced row and the outbox / inbox / dead letter through the
 * engine's replica reset. Nothing is written to the event log, so nothing is
 * pushed: the account keeps its copy, and with sync on the next sync downloads
 * it again from scratch. Unpushed local changes are discarded.
 */
export async function clearLocalData(db: AppDb): Promise<ClearLocalDataStats> {
  const result = await db.resetLocalReplica({ discardPending: true });
  if (result.deferred) throw new Error("Another tab is syncing. Close it and try again.");
  return { removed: result.removedRows, discardedPending: result.discardedPending };
}

/** Library rows a reset would drop. */
export function countLocalData(db: AppDb): number {
  return userCollectionIds
    .filter((id) => !keptCollections.has(id))
    .reduce((sum, id) => sum + [...keyedCollection(db, id).keys()].length, 0);
}
