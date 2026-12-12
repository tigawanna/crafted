/* Events pulled from the server. Deleting one forgets it in the Go event log;
   the row it changed stays as it is. */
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
import { unwrapUnknownError } from "@repo/utils/errors";
import { count, useLiveQuery } from "@tanstack/react-db";
import { Inbox } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Route } from "..";

const ROUTE_ID = "/_dashboard/events/" as const;
const LABELS = { syncedLabel: "Applied", pendingLabel: "Pending" };
const columns = eventQueueColumns({ ...LABELS, seqSortKey: "globalSeq" });

export function InboxList({ onTotalPages }: { onTotalPages: (totalPages: number) => void }) {
  const db = useAppDb();
  const { page = 1, q = "", sortBy, sortDirection } = Route.useSearch();
  const { clearSearch } = usePageSearchQuery(ROUTE_ID);
  const [inspecting, setInspecting] = useState<SyncEventView | null>(null);

  const keyword = q.trim();
  const offset = listOffset(page);
  const sortDir = listSortDirection(sortDirection);

  const { data: items, isLoading } = useLiveQuery(
    (query) => {
      const base = query.from({ row: db.collections.inbox });
      const filtered = keyword
        ? base.where(({ row }) => orIlike(keyword, row.collectionId, row.type, row.eventId))
        : base;
      return filtered
        .orderBy(({ row }) => listOrderByRef(row, sortBy, "globalSeq"), sortDir)
        .limit(ADMIN_LIST_PER_PAGE)
        .offset(offset);
    },
    [keyword, offset, sortBy, sortDir],
  );

  const { data: totals } = useLiveQuery(
    (query) => {
      const base = query.from({ row: db.collections.inbox });
      const filtered = keyword
        ? base.where(({ row }) => orIlike(keyword, row.collectionId, row.type, row.eventId))
        : base;
      return filtered.select(({ row }) => ({ total: count(row.eventId) }));
    },
    [keyword],
  );

  const rows = (items ?? []).map(toEventView);
  const totalPages = totalPagesFromCount(totals?.[0]?.total ?? 0);

  useEffect(() => {
    onTotalPages(totalPages);
  }, [onTotalPages, totalPages]);

  async function handleDelete(eventId: string) {
    await db.collections.inbox.delete(eventId).isPersisted.promise;
  }

  if (isLoading) return <RouterPendingComponent />;

  if (rows.length === 0) {
    return (
      <LibraryEmpty
        icon={Inbox}
        title="Inbox is empty"
        description="Events received from the server will appear here once you sync."
        hasSearch={keyword.length > 0}
        onClearSearch={clearSearch}
        dataTest="inbox-empty"
      />
    );
  }

  return (
    <>
      <ResponsiveEntityTable
        rows={rows}
        columns={columns}
        mobileTitle={(row) => row.collectionId}
        mobileSubtitle={(row) => row.type}
        dataTest="inbox-table"
        defaultSortBy="globalSeq"
        actions={(row) => (
          <EventQueueRowActions
            onInspect={() => setInspecting(row)}
            onDelete={() => {
              void handleDelete(row.eventId).catch((err: unknown) => {
                toast.error("Failed to delete event", {
                  description: unwrapUnknownError(err).message,
                });
              });
            }}
          />
        )}
      />
      {inspecting ? (
        <EventPayloadDialog
          {...LABELS}
          event={inspecting}
          open
          onOpenChange={(open) => {
            if (!open) setInspecting(null);
          }}
          onDelete={handleDelete}
        />
      ) : null}
    </>
  );
}
