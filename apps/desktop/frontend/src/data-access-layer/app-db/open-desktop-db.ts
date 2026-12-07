/* Opens the desktop AppDb. The one place phase 3 swaps memory for the Go-owned SQLite driver. */
import type { AppDb } from "@repo/app-db/collections/types";
import { createMemoryAppDb } from "@repo/app-db/memory/create-memory-app-db";
import { sampleLibrarySeed } from "@repo/app-db/memory/sample-library";

let opening: Promise<AppDb> | null = null;

/**
 * Interim store: an in-memory AppDb, so nothing survives a restart. Non-production builds
 * start with the sample library so the dashboard has something to show.
 * Phase 3 replaces this body with event-sourced persistence over Wails-bound
 * Go SQLite; callers and components do not change.
 */
export function openDesktopDb(): Promise<AppDb> {
  opening ??= createMemoryAppDb({
    clientId: "desktop",
    seed: import.meta.env.MODE === "production" ? undefined : sampleLibrarySeed,
  });
  return opening;
}

/** Desktop data does not persist until the Go SQLite driver lands (phase 3). */
export const desktopDbPersists = false;
