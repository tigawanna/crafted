/* Header actions for the events page: live sync state with "Sync now", Clear
   outbox / inbox (confirmed), and the dead letter's Retry all. */
import { ClearQueueButton } from "@/components/sync-events/ClearQueueButton";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { goStoreClient } from "@/data-access-layer/app-db/go/store-client";
import { STORE_STATUS_KEY, storeStatusQueryOptions } from "@/modules/sync/store-status";
import { Status } from "@/services/auth/desktop-auth";
import { useDesktopAuth } from "@/services/auth/use-desktop-auth";
import { useAppDb } from "@repo/app-db/react";
import { unwrapUnknownError } from "@repo/utils/errors";
import { useMutation, useQuery } from "@tanstack/react-query";
import { RefreshCw, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { useDeadLetterActions } from "./use-dead-letter-actions";

export function SyncStatusActions() {
  const session = useDesktopAuth();
  const signedIn = session.status === Status.StatusAuthenticated;
  const { data: status } = useQuery(storeStatusQueryOptions);
  const syncNow = useMutation({
    mutationFn: () => goStoreClient.syncNow(),
    onSuccess(summary) {
      // A run can push some events and still fail a phase; surface both.
      if (summary.errors?.length) {
        toast.error("Sync finished with errors", { description: summary.errors.join("\n") });
        return;
      }
      toast.success("Synced", {
        description: `${summary.pushed} sent, ${summary.pulled} received`,
      });
    },
    onError(err: unknown) {
      toast.error("Sync failed", { description: unwrapUnknownError(err).message });
    },
    meta: { invalidates: [STORE_STATUS_KEY] },
  });
  const syncing = syncNow.isPending || status?.isSyncing === true;

  return (
    <>
      <span
        className="text-muted-foreground text-sm"
        data-test="events-sync-status"
        aria-live="polite"
      >
        {syncing ? "Syncing…" : `${status?.pendingCount ?? 0} pending`}
      </span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!signedIn || syncing}
        title={signedIn ? undefined : "Sign in to sync"}
        onClick={() => syncNow.mutate()}
        data-test="events-sync-now-btn"
      >
        <RefreshCw className={syncing ? "size-4 animate-spin" : "size-4"} />
        Sync now
      </Button>
    </>
  );
}

export function DeadLetterRetryAllButton() {
  const { busyId, retry } = useDeadLetterActions();
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={busyId !== null}
      onClick={() => retry.mutate(undefined)}
      data-test="deadletter-retry-all-btn"
    >
      {retry.isPending ? <Spinner className="size-4" /> : <RotateCcw className="size-4" />}
      Retry all
    </Button>
  );
}

export function ClearOutboxButton() {
  return (
    <ClearQueueButton
      queue="outbox"
      description="Every change waiting to be pushed is dropped and never reaches your account. Rows on this device keep those changes, so this device and your account stay different until you reset local data in Settings."
      onClear={() => goStoreClient.discardPending()}
    />
  );
}

export function ClearInboxButton() {
  const db = useAppDb();
  // Deleting through the collection forgets the events in Go and reloads the
  // list. Go keeps events still waiting to be applied, so count what left.
  async function clear() {
    const inbox = db.collections.inbox;
    const keys = [...inbox.keys()];
    if (keys.length === 0) return 0;
    await inbox.delete(keys).isPersisted.promise;
    return keys.length - inbox.size;
  }
  return (
    <ClearQueueButton
      queue="inbox"
      description="Applied events received from your account are removed from this device's history. Rows are not changed; events still waiting to be applied stay."
      onClear={clear}
    />
  );
}
