/* The latest sync preflight answer, for the sync status and Settings. */
import { useSyncExternalStore } from "react";
import { getSyncAccessSnapshot, subscribeSyncAccess, type SyncAccess } from "./sync-access";

export function useSyncAccess(): SyncAccess | null {
  return useSyncExternalStore(subscribeSyncAccess, getSyncAccessSnapshot, () => null);
}
