/* Managed sync on desktop follows web: the preference is the shared settings
   row (`syncEnabled`, off by default), pushed into the Go engine's gate; Go
   only syncs while signed in. */
import type { AppDb } from "@repo/app-db/collections/types";
import { readAppSettings, updateAppSettings } from "@repo/app-db/settings/app-settings-rows";
import { desktopAuth, Status } from "@/services/auth/desktop-auth";
import type { StoreClient } from "./store-client";

/** Pushes the saved preference into the engine (on open). */
export async function applySyncPreference({ db, client }: { db: AppDb; client: StoreClient }) {
  await client.setSyncEnabled(readAppSettings(db).syncEnabled);
}

/** Saves the preference and applies it; turning sync on syncs right away. */
export async function setManagedSync({
  db,
  client,
  enabled,
}: {
  db: AppDb;
  client: StoreClient;
  enabled: boolean;
}) {
  updateAppSettings(db, { syncEnabled: enabled });
  await client.setSyncEnabled(enabled);
  if (enabled) await client.syncNow();
}

/**
 * Syncs whenever the session becomes authenticated, including a session
 * restored at startup (after the engine's first background run). Returns the
 * unsubscribe.
 */
export function syncOnSignIn({ client }: { client: StoreClient }) {
  let authenticated = desktopAuth.getSnapshot().status === Status.StatusAuthenticated;
  return desktopAuth.observe({
    onChange: () => {
      const now = desktopAuth.getSnapshot().status === Status.StatusAuthenticated;
      if (now && !authenticated) {
        client
          .syncNow()
          .catch((error: unknown) => console.error("[store] sync after sign-in", error));
      }
      authenticated = now;
    },
  });
}
