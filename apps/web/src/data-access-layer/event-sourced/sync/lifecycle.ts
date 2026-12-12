/* What happens around every sync, whatever started it: transfer progress and after-sync work. */
import { beginSyncProgress, finishSyncProgress } from "@/modules/sync/client/sync-progress";
import { subscribeBeforeDbClose, type AppDb } from "../collection";
import { subscribeAfterSync } from "./after-sync";

let installed = false;

/**
 * Idempotent; the slot schedule and "Sync now" both call it. Progress follows
 * the engine's `isSyncing` flag rather than one caller's await, so slot runs
 * reset the sidebar's transfer counters too.
 */
export function installSyncLifecycle({ db }: { db: AppDb }): void {
  if (installed) return;
  installed = true;
  const unsubscribeAfterSync = subscribeAfterSync({ db });

  let syncing = db.getSyncStatus().isSyncing;
  const unsubscribeStatus = db.subscribeSyncStatus((status) => {
    if (status.isSyncing === syncing) return;
    syncing = status.isSyncing;
    if (syncing) beginSyncProgress(status.pendingCount);
    else finishSyncProgress();
  });
  const unsubscribeClose = subscribeBeforeDbClose(() => {
    unsubscribeClose();
    unsubscribeStatus();
    unsubscribeAfterSync();
    installed = false; // a reopened database installs again with its own instance
  });
}
