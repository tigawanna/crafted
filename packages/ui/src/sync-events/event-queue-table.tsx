/* Badges, columns and row actions for the outbox / inbox tables (web and desktop). */
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ResponsiveColumn } from "@/components/library/ResponsiveEntityTable";
import { Eye, Trash2 } from "lucide-react";
import { formatEventDate, type SyncEventView } from "./event-view";

export function EventTypeBadge({ type }: { type: SyncEventView["type"] }) {
  if (type === "insert") {
    return (
      <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
        Insert
      </Badge>
    );
  }
  if (type === "update") {
    return (
      <Badge className="border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-300">
        Update
      </Badge>
    );
  }
  return (
    <Badge className="border-rose-500/30 bg-rose-500/15 text-rose-700 dark:text-rose-300">
      Delete
    </Badge>
  );
}

export type SyncStatusLabels = { syncedLabel: string; pendingLabel: string };

/** Synced, pending, or retrying after an error (the error shows on hover). */
export function SyncStatusBadge({
  event,
  syncedLabel,
  pendingLabel,
}: SyncStatusLabels & { event: Pick<SyncEventView, "sync" | "lastError" | "attemptCount"> }) {
  if (event.sync) {
    return (
      <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
        {syncedLabel}
      </Badge>
    );
  }
  if (event.lastError) {
    return (
      <Badge
        className="border-rose-500/30 bg-rose-500/15 text-rose-700 dark:text-rose-300"
        title={event.lastError}
        data-test="event-status-retrying"
      >
        Retrying ({event.attemptCount})
      </Badge>
    );
  }
  return (
    <Badge className="border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-300">
      {pendingLabel}
    </Badge>
  );
}

export function eventQueueColumns({
  syncedLabel,
  pendingLabel,
  seqSortKey,
}: SyncStatusLabels & { seqSortKey: "localSeq" | "globalSeq" }): ResponsiveColumn<SyncEventView>[] {
  return [
    {
      id: "type",
      header: "Type",
      sortKey: "type",
      cell: (row) => <EventTypeBadge type={row.type} />,
    },
    {
      id: "collection",
      header: "Collection",
      sortKey: "collectionId",
      cell: (row) => <span className="font-medium">{row.collectionId}</span>,
    },
    {
      id: "key",
      header: "Key",
      sortKey: "key",
      cell: (row) => <span className="font-mono text-xs">{row.key}</span>,
    },
    {
      id: "seq",
      header: "Seq",
      sortKey: seqSortKey,
      cell: (row) => row.globalSeq ?? "—",
      hideOnMobile: true,
    },
    {
      id: "status",
      header: "Status",
      sortKey: "sync",
      cell: (row) => (
        <SyncStatusBadge event={row} syncedLabel={syncedLabel} pendingLabel={pendingLabel} />
      ),
    },
    {
      id: "time",
      header: "Time",
      sortKey: "timestamp",
      cell: (row) => (
        <span className="text-muted-foreground">{formatEventDate(row.timestamp)}</span>
      ),
    },
  ];
}

/** Inspect, plus delete when the host can drop the event. */
export function EventQueueRowActions({
  onInspect,
  onDelete,
}: {
  onInspect: () => void;
  onDelete?: () => void;
}) {
  return (
    <div className="flex items-center justify-end gap-0.5">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8"
        onClick={onInspect}
        data-test="event-inspect-btn"
        aria-label="Inspect event"
      >
        <Eye className="size-3.5" />
      </Button>
      {onDelete ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="text-destructive hover:text-destructive size-8"
          onClick={onDelete}
          data-test="event-delete-btn"
          aria-label="Delete event"
        >
          <Trash2 className="size-3.5" />
        </Button>
      ) : null}
    </div>
  );
}
