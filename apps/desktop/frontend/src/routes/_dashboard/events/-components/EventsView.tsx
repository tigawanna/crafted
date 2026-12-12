/* Desktop events page: the Go store's outbox, inbox and dead letter, plus the
   errors the last sync hit. Mirrors web's /events over the Go event log. */
import { EventSourcedListScaffold } from "@/components/library/EventSourcedListScaffold";
import { EventSourcedSortToolbar } from "@/components/library/EventSourcedSortToolbar";
import { EventQueueTabs } from "@/components/sync-events/EventQueueTabs";
import { desktopDbPersists } from "@/data-access-layer/app-db/open-desktop-db";
import { deadLetterCollection } from "@/modules/sync/dead-letter-collection";
import { useAppDb } from "@repo/app-db/react";
import type { EventQueueTab } from "@repo/app-db/query/list-search";
import { createSortableColumns } from "@repo/libs/tanstack/db/sortable-columns";
import { useState } from "react";
import { Route } from "..";
import { DeadLetterList } from "./DeadLetterList";
import {
  ClearInboxButton,
  ClearOutboxButton,
  DeadLetterRetryAllButton,
  SyncStatusActions,
} from "./EventsActions";
import { InboxList } from "./InboxList";
import { OutboxList } from "./OutboxList";
import { SyncErrorIndicator, SyncProblems } from "./SyncProblems";

const ROUTE_ID = "/_dashboard/events/" as const;

const EVENT_TAB_HINTS: Record<EventQueueTab, string> = {
  outbox: "Local changes waiting to be pushed to the server.",
  inbox: "Remote changes received from the server and applied on this device.",
  deadletter: "Events sync gave up on. Retry to send them again, or discard to drop them.",
};

function SortToolbar({ tab }: { tab: EventQueueTab }) {
  const db = useAppDb();
  if (tab === "outbox") {
    return (
      <EventSourcedSortToolbar
        collection={db.collections.outbox}
        sortableColumns={createSortableColumns(db.collections.outbox, [
          { value: "type", label: "Type" },
          { value: "collectionId", label: "Collection" },
          { value: "localSeq", label: "Seq" },
          { value: "attemptCount", label: "Attempts" },
          { value: "timestamp", label: "Time" },
        ])}
        defaultSortBy="localSeq"
      />
    );
  }
  if (tab === "inbox") {
    return (
      <EventSourcedSortToolbar
        collection={db.collections.inbox}
        sortableColumns={createSortableColumns(db.collections.inbox, [
          { value: "type", label: "Type" },
          { value: "collectionId", label: "Collection" },
          { value: "globalSeq", label: "Seq" },
          { value: "sync", label: "Status" },
          { value: "timestamp", label: "Time" },
        ])}
        defaultSortBy="globalSeq"
      />
    );
  }
  const deadletter = deadLetterCollection();
  return (
    <EventSourcedSortToolbar
      collection={deadletter}
      sortableColumns={createSortableColumns(deadletter, [
        { value: "collectionId", label: "Collection" },
        { value: "type", label: "Type" },
        { value: "reason", label: "Reason" },
        { value: "failedAt", label: "Failed" },
      ])}
      defaultSortBy="failedAt"
    />
  );
}

export function EventsView() {
  const navigate = Route.useNavigate();
  const { tab: tabParam } = Route.useSearch();
  const tab: EventQueueTab = tabParam ?? "outbox";
  const [totalPages, setTotalPages] = useState(0);

  if (!desktopDbPersists()) {
    return (
      <p className="text-muted-foreground p-6 text-sm" data-test="events-page-preview">
        Sync events need the desktop app: this browser preview keeps data in memory and never syncs.
      </p>
    );
  }

  function setTab(next: EventQueueTab) {
    void navigate({
      search: (prev) => ({
        ...prev,
        tab: next === "outbox" ? undefined : next,
        page: undefined,
        sortBy: undefined,
        sortDirection: undefined,
      }),
      replace: true,
    });
    setTotalPages(0);
  }

  return (
    <EventSourcedListScaffold
      routeID={ROUTE_ID}
      title="Sync events"
      description={EVENT_TAB_HINTS[tab]}
      searchPlaceholder="Search events…"
      totalPages={totalPages}
      dataTest="events-page"
      filters={<SortToolbar tab={tab} />}
      actions={
        <>
          <SyncErrorIndicator />
          <SyncStatusActions />
          {tab === "outbox" ? <ClearOutboxButton /> : null}
          {tab === "inbox" ? <ClearInboxButton /> : null}
          {tab === "deadletter" ? <DeadLetterRetryAllButton /> : null}
        </>
      }
    >
      <SyncProblems tab={tab} />

      <EventQueueTabs value={tab} onValueChange={setTab} />

      {tab === "outbox" ? <OutboxList onTotalPages={setTotalPages} /> : null}
      {tab === "inbox" ? <InboxList onTotalPages={setTotalPages} /> : null}
      {tab === "deadletter" ? <DeadLetterList onTotalPages={setTotalPages} /> : null}
    </EventSourcedListScaffold>
  );
}
