/* Status bar sync slot: state at a glance. Clicking opens the same small
   popover as background work — what sync is doing now, plus the way into the
   events page and the full sync settings — instead of navigating away at once. */
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { StoreSyncStatus } from "@/data-access-layer/app-db/go/store-client";
import { describeSyncError } from "@/modules/sync/sync-error-copy";
import { storeStatusQueryOptions } from "@/modules/sync/store-status";
import { formatLocaleDateTime } from "@repo/utils/date-helpers";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CircleAlert, CloudCheck, CloudOff, RefreshCw } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

type SyncLook = {
  icon: ReactNode;
  label: string;
  /** One sentence of context under the label. */
  detail: string;
  /** Trigger tooltip; the raw error wins when there is one. */
  title: string;
};

function syncLook({ data }: { data: StoreSyncStatus | undefined }): SyncLook {
  if (data?.isSyncing) {
    return {
      icon: <RefreshCw className="size-3 animate-spin" aria-hidden />,
      label: "Syncing…",
      detail: "Pushing and pulling changes with your sync server.",
      title: "Sync in progress",
    };
  }
  if (data?.lastError) {
    return {
      icon: <CircleAlert className="size-3 text-error" aria-hidden />,
      label: "Sync error",
      detail: describeSyncError({ message: data.lastError }).hint,
      title: data.lastError,
    };
  }
  if (data?.deadLetterCount) {
    return {
      icon: <CircleAlert className="size-3 text-warning" aria-hidden />,
      label: `${data.deadLetterCount} rejected`,
      detail: "Events sync gave up on. Retry or discard them on the events page.",
      title: `${data.deadLetterCount} rejected event(s)`,
    };
  }
  if (data?.lastSyncAt) {
    return {
      icon: <CloudCheck className="size-3" aria-hidden />,
      label: data.pendingCount > 0 ? `${data.pendingCount} waiting to sync` : "Synced",
      detail: `Last sync ${formatLocaleDateTime(data.lastSyncAt)}.`,
      title: `Last sync ${formatLocaleDateTime(data.lastSyncAt)}`,
    };
  }
  return {
    icon: <CloudOff className="size-3" aria-hidden />,
    label: "Local only",
    detail:
      "Sign in and turn on managed sync in Settings to keep this device and the web app in step.",
    title: "Not synced yet",
  };
}

export function SyncItem({ itemClass }: { itemClass: string }) {
  const { data } = useQuery(storeStatusQueryOptions);
  const [open, setOpen] = useState(false);
  const look = syncLook({ data });
  const lastSynced = data?.lastSyncAt
    ? ` Last synced ${formatLocaleDateTime(data.lastSyncAt)}.`
    : "";
  const detail = data?.lastError ? `${look.detail}${lastSynced}` : look.detail;
  // Rejected events live on their own tab; a plain error reads better on the outbox.
  const eventsSearch = data?.deadLetterCount ? { tab: "deadletter" as const } : undefined;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={itemClass}
          title={look.title}
          data-test="desktop-status-sync"
        >
          {look.icon}
          <span>{look.label}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        className="w-80 p-0"
        data-test="desktop-sync-popover"
      >
        <div className="flex items-center justify-between border-b border-base-content/10 px-3 py-2">
          <span className="text-xs font-medium text-muted-foreground">Sync</span>
        </div>
        <div className="flex flex-col gap-1 px-3 py-2.5">
          <span className="flex items-center gap-1.5 text-sm font-medium">
            {look.icon}
            {look.label}
          </span>
          <p className="text-xs text-muted-foreground">{detail}</p>
          {data?.lastError ? (
            <p className="truncate text-xs text-error/80" title={data.lastError}>
              {data.lastError}
            </p>
          ) : null}
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-base-content/10 px-3 py-2">
          <Link
            to="/events"
            search={eventsSearch}
            className="text-xs text-muted-foreground hover:text-base-content"
            onClick={() => setOpen(false)}
          >
            Show activity
          </Link>
          <Button asChild variant="ghost" size="xs">
            <Link to="/settings" hash="sync" onClick={() => setOpen(false)}>
              Sync settings
            </Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
