/* Columns and row actions for the dead-letter table (web and desktop). */
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { ResponsiveColumn } from "@/components/library/ResponsiveEntityTable";
import type { DeadLetterEntry } from "event-sourced-collection";
import { RotateCcw, Trash2 } from "lucide-react";
import { EventTypeBadge } from "./event-queue-table";
import { formatEventDate } from "./event-view";

export type DeadLetterRow = DeadLetterEntry & { id: string };

export function toDeadLetterRow(entry: DeadLetterEntry): DeadLetterRow {
  return { ...entry, id: entry.eventId };
}

export const deadLetterColumns: ResponsiveColumn<DeadLetterRow>[] = [
  {
    id: "collection",
    header: "Collection",
    sortKey: "collectionId",
    cell: (row) => <span className="font-medium">{row.collectionId}</span>,
  },
  {
    id: "key",
    header: "Key",
    cell: (row) => <span className="font-mono text-xs">{String(row.key)}</span>,
  },
  {
    id: "type",
    header: "Type",
    cell: (row) => <EventTypeBadge type={row.type} />,
    hideOnMobile: true,
  },
  {
    id: "reason",
    header: "Reason",
    cell: (row) => (
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-1">
          <Badge variant="outline">{row.reason}</Badge>
          {row.code ? (
            <Badge variant="outline" className="font-mono">
              {row.code}
            </Badge>
          ) : null}
          {row.direction === "inbound" ? <Badge variant="secondary">pulled</Badge> : null}
        </div>
        <span
          className="text-muted-foreground line-clamp-2 whitespace-normal text-xs"
          title={row.message}
        >
          {row.message}
        </span>
      </div>
    ),
  },
  {
    id: "failed",
    header: "Failed",
    sortKey: "failedAt",
    cell: (row) => <span className="text-muted-foreground">{formatEventDate(row.failedAt)}</span>,
  },
];

/** Retry and Discard for one row. `busy` disables both; `retrying` spins Retry. */
export function DeadLetterRowActions({
  busy,
  retrying,
  onRetry,
  onDiscard,
}: {
  busy: boolean;
  retrying: boolean;
  onRetry: () => void;
  onDiscard: () => void;
}) {
  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={onRetry}
        data-test="deadletter-retry-btn"
      >
        {retrying ? <Spinner className="size-3.5" /> : <RotateCcw className="size-3.5" />}
        Retry
      </Button>
      <Button
        type="button"
        size="sm"
        variant="destructive"
        disabled={busy}
        onClick={onDiscard}
        data-test="deadletter-discard-btn"
      >
        <Trash2 className="size-3.5" />
        Discard
      </Button>
    </div>
  );
}
