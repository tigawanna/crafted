/* Retry / Discard for dead-lettered events. No event id means every entry.
   The list refreshes itself from the store:status event the engine emits. */
import { goStoreClient } from "@/data-access-layer/app-db/go/store-client";
import { STORE_STATUS_KEY } from "@/modules/sync/store-status";
import { unwrapUnknownError } from "@repo/utils/errors";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

export function useDeadLetterActions() {
  const retry = useMutation({
    mutationFn: (eventId?: string) => goStoreClient.retryDeadLetter(eventId),
    onSuccess(cleared) {
      toast.success(cleared > 0 ? `Requeued ${cleared} event(s)` : "Nothing to retry");
    },
    onError(err: unknown) {
      toast.error("Retry failed", { description: unwrapUnknownError(err).message });
    },
    meta: { invalidates: [STORE_STATUS_KEY] },
  });
  const discard = useMutation({
    mutationFn: (eventId?: string) => goStoreClient.discardDeadLetter(eventId),
    onSuccess(dropped) {
      toast.success(dropped > 0 ? `Discarded ${dropped} event(s)` : "Nothing to discard");
    },
    onError(err: unknown) {
      toast.error("Discard failed", { description: unwrapUnknownError(err).message });
    },
    meta: { invalidates: [STORE_STATUS_KEY] },
  });

  // "*" marks an all-entries action, which disables every row.
  let busyId: string | null = null;
  if (retry.isPending) busyId = retry.variables ?? "*";
  else if (discard.isPending) busyId = discard.variables ?? "*";
  return { busyId, retry, discard };
}
