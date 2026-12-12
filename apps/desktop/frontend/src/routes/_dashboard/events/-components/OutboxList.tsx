/* Local changes waiting to push. Read-only on desktop: the Go store keeps
   unpushed events (Forget skips them), so there is no delete. */
import { ADMIN_LIST_PER_PAGE } from "@/components/pagination/constants";
import { usePageSearchQuery } from "@/components/search/use-page-search-query";
import { LibraryEmpty } from "@/components/library/LibraryEmpty";
import { ResponsiveEntityTable } from "@/components/library/ResponsiveEntityTable";
import { EventPayloadDialog } from "@/components/sync-events/EventPayloadDialog";
import {
  EventQueueRowActions,
  eventQueueColumns,
} from "@/components/sync-events/event-queue-table";
import { toEventView, type SyncEventView } from "@/components/sync-events/event-view";
import { useAppDb } from "@repo/app-db/react";
import {
  listOffset,
  listOrderByRef,
  listSortDirection,
  orIlike,
  totalPagesFromCount,
} from "@repo/app-db/query/list-query";
import { RouterPendingComponent } from "@repo/libs/tanstack/router/RouterPendingComponent";
import { count, eq, useLiveQuery } from "@tanstack/react-db";
import { Inbox } from "lucide-react";
import { useEffect, useState } from "react";
import { Route } from "..";

const ROUTE_ID = "/_dashboard/events/" as const;
const LABELS = { syncedLabel: "Pushed", pendingLabel: "Pending" };
const columns = eventQueueColumns({ ...LABELS, seqSortKey: "localSeq" });

export function OutboxList({ onTotalPages }: { onTotalPages: (totalPages: number) => void }) {
  const db = useAppDb();
  const { page = 1, q = "", sortBy, sortDirection } = Route.useSearch();
  const { clearSearch } = usePageSearchQuery(ROUTE_ID);
  const [inspecting, setInspecting] = useState<SyncEventView | null>(null);

  const keyword = q.trim();
  const offset = listOffset(page);
  const sortDir = listSortDirection(sortDirection);

  const { data: items, isLoading } = useLiveQuery(
    (query) => {
      const waiting = query
        .from({ row: db.collections.outbox })
        .where(({ row }) => eq(row.sync, false));
      const filtered = keyword
        ? waiting.where(({ row }) =>
            orIlike(keyword, row.collectionId, row.type, row.eventId, row.lastError),
          )
        : waiting;
      return filtered
        .orderBy(({ row }) => listOrderByRef(row, sortBy, "localSeq"), sortDir)
        .limit(ADMIN_LIST_PER_PAGE)
        .offset(offset);
    },
    [keyword, offset, sortBy, sortDir],
  );

  const { data: totals } = useLiveQuery(
    (query) => {
      const waiting = query
        .from({ row: db.collections.outbox })
        .where(({ row }) => eq(row.sync, false));
      const filtered = keyword
        ? waiting.where(({ row }) =>
            orIlike(keyword, row.collectionId, row.type, row.eventId, row.lastError),
          )
        : waiting;
      return filtered.select(({ row }) => ({ total: count(row.eventId) }));
    },
    [keyword],
  );

  const rows = (items ?? []).map(toEventView);
  const totalPages = totalPagesFromCount(totals?.[0]?.total ?? 0);

  useEffect(() => {
    onTotalPages(totalPages);
  }, [onTotalPages, totalPages]);

  if (isLoading) return <RouterPendingComponent />;

  if (rows.length === 0) {
    return (
      <LibraryEmpty
        icon={Inbox}
        title="Outbox is empty"
        description="Local changes waiting to be pushed to the server will appear here."
        hasSearch={keyword.length > 0}
        onClearSearch={clearSearch}
        dataTest="outbox-empty"
      />
    );
  }

  return (
    <>
      <ResponsiveEntityTable
        rows={rows}
        columns={columns}
        mobileTitle={(row) => row.collectionId}
        mobileSubtitle={(row) => row.lastError ?? row.type}
        dataTest="outbox-table"
        defaultSortBy="localSeq"
        actions={(row) => <EventQueueRowActions onInspect={() => setInspecting(row)} />}
      />
      {inspecting ? (
        <EventPayloadDialog
          {...LABELS}
          event={inspecting}
          open
          onOpenChange={(open) => {
            if (!open) setInspecting(null);
          }}
        />
      ) : null}
    </>
  );
}
