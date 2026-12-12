/* Opens the desktop AppDb: Go-owned SQLite inside the Wails app, a seeded memory
   DB in a plain browser (frontend dev without Go). Components never know which. */
import type { AppDb } from "@repo/app-db/collections/types";
import { createMemoryAppDb } from "@repo/app-db/memory/create-memory-app-db";
import { sampleLibrarySeed } from "@repo/app-db/memory/sample-library";
import { openGoAppDb } from "./go/open-go-db";
import { waitForWailsHost } from "./wails-host";

let opening: Promise<AppDb> | null = null;
let persists = false;

async function open(): Promise<AppDb> {
  // Awaited, not checked once: on Linux Wails injects its environment after
  // the page loads, so a synchronous check could fall back to memory by mistake.
  if (!(await waitForWailsHost())) {
    // Frontend dev in a plain browser: keep the UI usable on sample data.
    return createMemoryAppDb({
      clientId: "desktop",
      seed: import.meta.env.MODE === "production" ? undefined : sampleLibrarySeed,
    });
  }
  // Inside the app a store failure must surface, never fall back to memory silently.
  const db = await openGoAppDb();
  persists = true;
  return db;
}

export function openDesktopDb(): Promise<AppDb> {
  opening ??= open();
  return opening;
}

/** True once the Go store opened; false while data only lives in memory. */
export function desktopDbPersists(): boolean {
  return persists;
}
