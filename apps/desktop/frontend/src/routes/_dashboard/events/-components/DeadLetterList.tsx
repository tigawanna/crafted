/* Events sync gave up on, with the server's reason. Retry pushes outbound
   events again right away (needs sign-in); inbound ones replay on the next sync. */
import { ADMIN_LIST_PER_PAGE } from "@/components/pagination/constants";
import { usePageSearchQuery } from "@/components/search/use-page-search-query";
import { LibraryEmpty } from "@/components/library/LibraryEmpty";
import { ResponsiveEntityTable } from "@/components/library/ResponsiveEntityTable";
import {
  DeadLetterRowActions,
  deadLetterColumns,
  toDeadLetterRow,
} from "@/components/sync-events/dead-letter-table";
import {
  listOffset,
  listOrderByRef,
  listSortDirection,
  orIlike,
  totalPagesFromCount,
} from "@repo/app-db/query/list-query";
import { RouterPendingComponent } from "@repo/libs/tanstack/router/RouterPendingComponent";
import { count, useLiveQuery } from "@tanstack/react-db";
import { Inbox } from "lucide-react";
import { useEffect } from "react";
import { deadLetterCollection } from "@/modules/sync/dead-letter-collection";
import { Route } from "..";
import { useDeadLetterActions } from "./use-dead-letter-actions";

const ROUTE_ID = "/_dashboard/events/" as const;

export function DeadLetterList({ onTotalPages }: { onTotalPages: (totalPages: number) => void }) {
  const deadletter = deadLetterCollection();
  const { page = 1, q = "", sortBy, sortDirection } = Route.useSearch();
  const { clearSearch } = usePageSearchQuery(ROUTE_ID);
  const { busyId, retry, discard } = useDeadLetterActions();

  const keyword = q.trim();
  const offset = listOffset(page);
  const sortDir = listSortDirection(sortDirection);

  const { data: items, isLoading } = useLiveQuery(
    (query) => {
      const base = query.from({ row: deadletter });
      const filtered = keyword
        ? base.where(({ row }) =>
            orIlike(keyword, row.collectionId, row.type, row.eventId, row.reason, row.message),
          )
        : base;
      return filtered
        .orderBy(({ row }) => listOrderByRef(row, sortBy, "failedAt"), sortDir)
        .limit(ADMIN_LIST_PER_PAGE)
        .offset(offset);
    },
    [keyword, offset, sortBy, sortDir],
  );

  const { data: totals } = useLiveQuery(
    (query) => {
      const base = query.from({ row: deadletter });
      const filtered = keyword
        ? base.where(({ row }) =>
            orIlike(keyword, row.collectionId, row.type, row.eventId, row.reason, row.message),
          )
        : base;
      return filtered.select(({ row }) => ({ total: count(row.eventId) }));
    },
    [keyword],
  );

  const rows = (items ?? []).map(toDeadLetterRow);
  const totalPages = totalPagesFromCount(totals?.[0]?.total ?? 0);

  useEffect(() => {
    onTotalPages(totalPages);
  }, [onTotalPages, totalPages]);

  if (isLoading) return <RouterPendingComponent />;

  if (rows.length === 0) {
    return (
      <LibraryEmpty
        icon={Inbox}
        title="Dead letter is empty"
        description="Events the server rejected, or that ran out of retries, appear here. Retry to send them again, or discard to drop them."
        hasSearch={keyword.length > 0}
        onClearSearch={clearSearch}
        dataTest="deadletter-empty"
      />
    );
  }

  return (
    <ResponsiveEntityTable
      rows={rows}
      columns={deadLetterColumns}
      mobileTitle={(row) => row.collectionId}
      mobileSubtitle={(row) => row.message || row.reason}
      dataTest="deadletter-table"
      defaultSortBy="failedAt"
      actions={(row) => (
        <DeadLetterRowActions
          busy={busyId === row.eventId || busyId === "*"}
          retrying={busyId === row.eventId}
          onRetry={() => retry.mutate(row.eventId)}
          onDiscard={() => discard.mutate(row.eventId)}
        />
      )}
    />
  );
}
