/* The singleton settings row plus the managed-sync on/off gate. */
import type { AppDb } from "./collection";
import type { AppSettings } from "./schemas";
import { waitForAfterSync } from "./sync/after-sync";
import { installSyncLifecycle } from "./sync/lifecycle";
import { APP_SETTINGS_ID, readAppSettings } from "@repo/app-db/settings/app-settings-rows";

export {
  APP_SETTINGS_ID,
  readAppSettings,
  updateAppSettings,
} from "@repo/app-db/settings/app-settings-rows";

/**
 * The engine flips its in-memory gate at once (so `getSyncEnabled()` and a
 * following sync see it); only persisting it to `syncmeta` is async. The
 * settings row stays the source of truth and re-applies the gate on every
 * open, so a failed write only needs a log. An unchanged gate is skipped:
 * auto-sync treats every "enabled" call as a reason to sync at once.
 */
function setEngineSyncGate(db: AppDb, enabled: boolean): void {
  if (db.getSyncEnabled() === enabled) return;
  db.setSyncEnabled(enabled).catch((err: unknown) => {
    console.warn("[sync] could not persist the sync gate", err);
  });
}

export function applyManagedSyncGate(db: AppDb, isAuthenticated: boolean): AppSettings {
  const settings = readAppSettings(db);
  setEngineSyncGate(db, Boolean(isAuthenticated && settings.syncEnabled));
  return settings;
}

/**
 * One library sync: it pushes the outbox batch by batch until drained, then
 * pulls every page. Resolves after the after-sync work (rebuild recovery,
 * compaction, squash, prune) the sync queued, so callers see the final state.
 * Background syncs run on slots instead (`startBackgroundSync`).
 */
export async function runManagedSync(db: AppDb, mode: "background" | "manual") {
  installSyncLifecycle({ db });
  const result = mode === "manual" ? await db.manualSync() : await db.sync();
  await waitForAfterSync();
  return {
    pushed: result.pushed,
    pulled: result.pulled,
    deferred: result.deferred,
    errors: result.errors,
  };
}

/**
 * Drops this device's synced data and pulls it back from the server.
 * Pushes first so no local edit is lost; refuses if anything is still unsent.
 * The library removes rows without authoring delete events.
 */
export async function resetLocalCopy(db: AppDb) {
  if (!db.getSyncEnabled()) throw new Error("Turn on managed sync and stay signed in first");

  const pushed = await runManagedSync(db, "manual");
  if (pushed.deferred) throw new Error("Another tab is syncing. Close it and try again.");
  const pending = db.getSyncStatus().pendingCount;
  if (pending > 0) {
    throw new Error(`${pending} local change(s) could not be uploaded. Sync them first.`);
  }

  const reset = await db.resetLocalReplica();
  if (reset.deferred) throw new Error("Another tab is syncing. Close it and try again.");

  const pulled = await runManagedSync(db, "manual");
  return { removed: reset.removedRows, pulled: pulled.pulled, errors: pulled.errors };
}

export function setManagedSyncEnabled(
  db: AppDb,
  enabled: boolean,
  isAuthenticated: boolean,
): AppSettings {
  const current = readAppSettings(db);
  if (db.collections.settings.has(APP_SETTINGS_ID)) {
    db.collections.settings.update(APP_SETTINGS_ID, (draft) => {
      draft.syncEnabled = enabled;
    });
  } else {
    db.collections.settings.insert({ ...current, syncEnabled: enabled });
  }
  const next = readAppSettings(db);
  // Turning the gate on makes the background schedule sync at once.
  setEngineSyncGate(db, Boolean(isAuthenticated && next.syncEnabled));
  return next;
}
