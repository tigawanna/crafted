/* Background sync on fixed UTC slots, shared by every provider mount. */
import type { AutoSyncController } from "event-sourced-collection";
import { subscribeBeforeDbClose, type AppDb } from "../collection";
import { SYNC_SLOT } from "@/modules/sync/client/sync-slot";
import { installSyncLifecycle } from "./lifecycle";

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
