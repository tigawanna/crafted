/* What sync ran into, above the queues. The last failure is a slim strip with a
   plain-language title; the raw error sits behind "Details". Dismissing it leaves
   SyncErrorIndicator (a red icon in the header) that brings it back. */
import { Button } from "@/components/ui/button";
import { describeSyncError } from "@/modules/sync/sync-error-copy";
import { storeStatusQueryOptions } from "@/modules/sync/store-status";
import type { EventQueueTab } from "@repo/app-db/query/list-search";
import { formatLocaleDateTime } from "@repo/utils/date-helpers";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CircleAlert, Inbox, X } from "lucide-react";
import { useState } from "react";
import { useSyncErrorDismissal } from "./use-sync-error-dismissal";

function useLastSyncError() {
  const { data: status } = useQuery(storeStatusQueryOptions);
  const error = status?.lastError ?? null;
  return { status, error, ...useSyncErrorDismissal({ error }) };
}

/** Header icon shown only while the error strip is dismissed. */
export function SyncErrorIndicator() {
  const { error, hidden, show } = useLastSyncError();
  if (!error || !hidden) return null;
  const { title } = describeSyncError({ message: error });
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="text-error hover:text-error size-8"
      title={`${title}. Show details`}
      aria-label="Show sync error"
      onClick={show}
      data-test="events-sync-error-indicator"
    >
      <CircleAlert className="size-4" />
    </Button>
  );
}

function LastSyncError({ message, lastSyncAt }: { message: string; lastSyncAt: number | null }) {
  const { dismiss } = useSyncErrorDismissal({ error: message });
  const [details, setDetails] = useState(false);
  const copy = describeSyncError({ message });
  const lastSynced = lastSyncAt ? ` Last synced ${formatLocaleDateTime(lastSyncAt)}.` : "";
  return (
    <div
      role="status"
      className="border-error/25 bg-error/5 flex items-start gap-3 rounded-lg border px-3 py-2.5 text-sm"
      data-test="events-last-sync-error"
    >
      <CircleAlert className="text-error mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{copy.title}</p>
        <p className="text-base-content/60 text-xs">
          {copy.hint}
          {lastSynced}
        </p>
        {details ? (
          <pre className="bg-base-200 text-base-content/70 mt-2 rounded px-2 py-1.5 font-mono text-[11px] break-all whitespace-pre-wrap">
            {message}
          </pre>
        ) : null}
      </div>
      <button
        type="button"
        className="text-base-content/60 hover:text-base-content shrink-0 text-xs underline-offset-4 hover:underline"
        onClick={() => setDetails(!details)}
        data-test="events-sync-error-details"
      >
        {details ? "Hide details" : "Details"}
      </button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="-my-1 size-6 shrink-0"
        aria-label="Dismiss sync error"
        onClick={dismiss}
        data-test="events-sync-error-dismiss"
      >
        <X className="size-3.5" />
      </Button>
    </div>
  );
}

export function SyncProblems({ tab }: { tab: EventQueueTab }) {
  const { status, error, hidden } = useLastSyncError();
  if (!status) return null;
  const showError = error !== null && !hidden;
  const showDeadLetter = status.deadLetterCount > 0 && tab !== "deadletter";
  if (!showError && !showDeadLetter) return null;

  return (
    <div className="flex flex-col gap-2" data-test="events-sync-problems">
      {showError ? <LastSyncError message={error} lastSyncAt={status.lastSyncAt} /> : null}
      {showDeadLetter ? (
        <div
          className="border-warning/25 bg-warning/5 flex items-center gap-3 rounded-lg border px-3 py-2 text-sm"
          data-test="events-deadletter-notice"
        >
          <Inbox className="text-warning size-4 shrink-0" aria-hidden />
          <p className="min-w-0 flex-1">
            {status.deadLetterCount} rejected event(s) won&apos;t retry on their own.
          </p>
          <Link
            to="/events"
            search={{ tab: "deadletter" }}
            className="text-primary shrink-0 text-xs font-medium underline-offset-4 hover:underline"
          >
            Review
          </Link>
        </div>
      ) : null}
    </div>
  );
}
