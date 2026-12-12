/* Which server this device syncs with, and whether it may sync right now: the
   official server needs a Cravfted sign-in; so does a custom one the sign-in
   is forwarded to. A custom one with its own token does not. */
import { queryOptions, useQuery } from "@tanstack/react-query";
import { goStoreClient } from "@/data-access-layer/app-db/go/store-client";
import { Status } from "@/services/auth/desktop-auth";
import { useDesktopAuth } from "@/services/auth/use-desktop-auth";

export const SYNC_TARGET_KEY = ["desktop-sync-target"];

export const syncTargetQueryOptions = queryOptions({
  queryKey: SYNC_TARGET_KEY,
  queryFn: () => goStoreClient.syncTarget(),
});

export function useCanSync() {
  const session = useDesktopAuth();
  const { data: target } = useQuery(syncTargetQueryOptions);
  const custom = target?.custom === true;
  const ownToken = custom && target?.forwardAuth !== true;
  return {
    canSync: ownToken || session.status === Status.StatusAuthenticated,
    /** True when sync runs without a Cravfted sign-in. */
    custom: ownToken,
    /** Why syncing is off, for a disabled button's tooltip. */
    reason: ownToken ? undefined : "Sign in to sync",
  };
}
