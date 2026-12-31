/* Work that follows every sync: rebuild recovery, compaction, squash and prune. */
import { BackendMismatchError, type SyncResult } from "event-sourced-collection";
import { DEFAULT_CLIENT_RETENTION_MS } from "@/modules/sync/shared/squash-plan";
import { compactOnClient } from "@/modules/sync/client/compaction/sync-compaction";
import { subscribeSyncComplete, type AppDb } from "../collection";
import { mergeEventHistory, squashLocalEvents } from "../resume/event-history";
import { wipeLocalDatabase } from "../recovery/local-reset";
import { retryRefusedResumes } from "./resume-limit";

/** Synced events older than this leave the device entirely; the server keeps its own copy. */
const LOCAL_EVENT_HORIZON_MS = 7 * 24 * 60 * 60 * 1000;

/** Each run waits for the one before it, so two syncs never compact or squash at once. */
let afterSyncChain: Promise<void> = Promise.resolve();

/** Queues the after-sync work after every finished sync, whatever started it. */
export function subscribeAfterSync({ db }: { db: AppDb }): () => void {
  return subscribeSyncComplete(({ result }) => {
    // The engine fires this inside its sync lock; chaining defers the work until
    // the sync has returned, and the maintenance calls below take the lock again.
    afterSyncChain = afterSyncChain
      .then(() => runAfterSync({ db, result }))
      .catch((err: unknown) => {
        console.warn("[sync] after-sync work failed", err);
      });
  });
}

/** Resolves once the work queued by every sync so far has finished. */
export function waitForAfterSync(): Promise<void> {
  return afterSyncChain;
}

/**
 * A server whose log was rebuilt wipes this device (when nothing is unsent).
 * After a clean sync, résumés the server refused for the plan's limit are sent
 * again if there is room now. This device may also plan and propose a library compaction;
 * synced events replaced by a later event for the same row are squashed once
 * they leave the retention window, and anything past the horizon is pruned.
 * Restore can reach back as far as what is left.
 */
async function runAfterSync({ db, result }: { db: AppDb; result: SyncResult }) {
  const rebuiltOnServer = result.errors.some((err) => err instanceof BackendMismatchError);
  if (rebuiltOnServer && db.getSyncStatus().pendingCount === 0) {
    await wipeLocalDatabase({ resumeSync: true });
    return;
  }
  if (result.deferred || result.errors.length > 0) return;

  try {
    await retryRefusedResumes({ db });
  } catch (err: unknown) {
    console.warn("[sync] could not resend résumés held back by the limit", err);
  }
  try {
    await compactOnClient(db);
  } catch (err: unknown) {
    console.warn("[sync compact] compaction failed", err);
  }
  const history = mergeEventHistory(db.collections.outbox.toArray, db.collections.inbox.toArray);
  await squashLocalEvents(db, history, Date.now() - DEFAULT_CLIENT_RETENTION_MS);
  await db.pruneSyncedEvents({ olderThanMs: LOCAL_EVENT_HORIZON_MS });
}
