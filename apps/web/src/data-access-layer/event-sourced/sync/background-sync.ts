/* Background sync on fixed UTC slots, shared by every provider mount. */
import type { AutoSyncController } from "event-sourced-collection";
import { subscribeBeforeDbClose, type AppDb } from "../collection";
import { installSyncLifecycle } from "./lifecycle";

/**
 * Sync at :00, :15, :30 and :45 UTC on every device. Nest scales to zero and
 * is billed while awake; when every client syncs in the same window, one
 * wake-up serves them all. The jitter spreads one slot's burst over 30 s.
 */
const SYNC_SLOT = { everyMs: 15 * 60_000, jitterMs: 30_000 };

let controller: AutoSyncController | null = null;

/**
 * Starts the slot schedule once per open database. The first run is
 * immediate; local edits, reconnects and retries wait for the next slot, while
 * turning sync on and "Sync now" stay immediate. The engine's sync gate
 * (signed in and managed sync on) still decides whether a run talks to the
 * server.
 */
export function startBackgroundSync({ db }: { db: AppDb }): void {
  if (controller) return;
  installSyncLifecycle({ db });
  controller = db.startAutoSync({
    align: SYNC_SLOT,
    isOnline: () => navigator.onLine,
    onError: (result) => {
      console.error("[sync] background sync errors", result.errors);
    },
  });
  const unsubscribe = subscribeBeforeDbClose(() => {
    unsubscribe();
    controller?.stop();
    controller = null;
  });
}
