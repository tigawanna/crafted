/* Why sync is paused, from the last preflight answer. Shown once, never as a toast per slot. */
import { syncAccessMessage } from "@/modules/sync/client/access/sync-access";
import { useSyncAccess } from "@/modules/sync/client/access/use-sync-access";
import { Link } from "@tanstack/react-router";

export function SyncAccessNotice() {
  const access = useSyncAccess();
  if (!access || access.allowed || !access.reason) return null;
  return (
    <div
      role="status"
      data-test="sync-access-notice"
      className="flex flex-col gap-1 rounded-box border border-warning/40 bg-warning/10 px-3 py-2 text-sm"
    >
      <span className="font-medium">Sync is paused</span>
      <span className="text-muted-foreground">{syncAccessMessage({ reason: access.reason })}</span>
      <span className="text-muted-foreground">
        Your changes stay on this device and upload once sync is allowed.
      </span>
      {access.reason === "PREMIUM_REQUIRED" ? (
        <Link to="/profile" className="w-fit text-primary underline-offset-4 hover:underline">
          Open your profile
        </Link>
      ) : null}
    </div>
  );
}
