import type { ReactNode } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { useAppDb } from "@repo/app-db/react";
import { ADMIN_LIST_PER_PAGE } from "@repo/app-db/query/list-query";
import { deleteWithReferences } from "@repo/app-db/rows/library-resolve";
import { useResumeFilter } from "@/components/library/resume-filter/use-resume-filter";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RouterPendingComponent } from "@repo/libs/tanstack/router/RouterPendingComponent";
import type { InitialQueryBuilder } from "@tanstack/db";
import { count, inArray, useLiveQuery } from "@tanstack/react-db";
import { Mic } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { createSortableColumns } from "@repo/libs/tanstack/db/sortable-columns";
import { EventSourcedListScaffold } from "@/components/library/EventSourcedListScaffold";
import { EntityViewToggle } from "@/components/library/EntityViewToggle";
import { EventSourcedSortToolbar } from "@/components/library/EventSourcedSortToolbar";
import { LibraryEmpty } from "@/components/library/LibraryEmpty";
import {
  listOffset,
  listOrderByRef,
  listSortDirection,
  orIlike,
  totalPagesFromCount,
} from "@repo/app-db/query/list-query";
import { unwrapUnknownError } from "@repo/utils/errors";
import { TalkCreateForm } from "./TalkCreateForm";
import { TalkEditForm } from "./TalkEditForm";
import { TalkListItems } from "./TalkListItems";
import { LibraryListActions } from "../LibraryListActions";
import { useOpenRow } from "../open-row/use-open-row";

const ROUTE_ID = "/_dashboard/talks/" as const;
const routeApi = getRouteApi(ROUTE_ID);

export function TalkList({ extraActions }: { extraActions?: ReactNode }) {
  const db = useAppDb();
  const { page = 1, q = "", view, sortBy, sortDirection } = routeApi.useSearch();
  const tableView = view === "table";
  const resumeFilter = useResumeFilter(ROUTE_ID);
  const libraryIds = resumeFilter.libraryIds("talks");
  const [createOpen, setCreateOpen] = useState(false);
  const { editing, setEditing } = useOpenRow({ collection: db.collections.resumeTalk });

  const keyword = q.trim();
  const offset = listOffset(page);
  const sortDir = listSortDirection(sortDirection);
  const filters = (
    <>
      <EventSourcedSortToolbar
        collection={db.collections.resumeTalk}
        sortableColumns={createSortableColumns(db.collections.resumeTalk, [
          { value: "title", label: "Title" },
          { value: "event", label: "Event" },
          { value: "date", label: "Date" },
          { value: "description", label: "Description" },
          { value: "updatedAt", label: "Updated" },
        ])}
        defaultSortBy="updatedAt"
      />
      <EntityViewToggle dataTest="talks-view-toggle" />
    </>
  );

  function filteredRows(query: InitialQueryBuilder) {
    const all = query.from({ row: db.collections.resumeTalk });
    const base = libraryIds ? all.where(({ row }) => inArray(row.id, libraryIds)) : all;
    return keyword
      ? base.where(({ row }) =>
          orIlike(keyword, row.title, row.event, row.date, row.description, row.searchableText),
        )
      : base;
  }

  const { data: items, isLoading } = useLiveQuery(
    (query) => {
      return filteredRows(query)
        .orderBy(({ row }) => listOrderByRef(row, sortBy, "updatedAt"), sortDir)
        .limit(ADMIN_LIST_PER_PAGE)
        .offset(offset);
    },
    [keyword, offset, sortBy, sortDir, libraryIds?.join(",")],
  );

  const { data: totals } = useLiveQuery(
    (query) => {
      return filteredRows(query).select(({ row }) => ({ total: count(row.id) }));
    },
    [keyword, libraryIds?.join(",")],
  );

  const totalItems = totals?.[0]?.total ?? 0;
  const totalPages = totalPagesFromCount(totalItems);
  const hasSearch = keyword.length > 0 || resumeFilter.active;

  function handleDelete(id: string) {
    try {
      deleteWithReferences(db, "resumeTalk", id);
      toast.success("Talk deleted");
    } catch (err: unknown) {
      toast.error("Failed to delete", { description: unwrapUnknownError(err).message });
    }
  }

  const actions = (
    <LibraryListActions
      extraActions={extraActions}
      onAdd={() => setCreateOpen(true)}
      dataTest="add-talks-btn"
    />
  );

  let body: ReactNode;
  if (isLoading) {
    body = <RouterPendingComponent />;
  } else if (items.length === 0) {
    body = (
      <LibraryEmpty
        icon={Mic}
        title="No Talks Yet"
        description="You haven't added any talks yet. Create your first entry to get started."
        actionLabel="Create Talk"
        onAction={() => setCreateOpen(true)}
        hasSearch={hasSearch}
        onClearSearch={resumeFilter.clearAll}
        dataTest="talks-empty"
      />
    );
  } else {
    body = (
      <TalkListItems
        items={items}
        tableView={tableView}
        onEdit={setEditing}
        onDelete={handleDelete}
      />
    );
  }

  return (
    <EventSourcedListScaffold
      routeID={ROUTE_ID}
      resumeFilter
      title="Talks"
      description="Talks and presentations in your local library."
      searchPlaceholder="Search talks…"
      totalPages={isLoading ? undefined : totalPages}
      actions={actions}
      filters={filters}
      dataTest="talks-list-page"
    >
      {body}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New Talk</DialogTitle>
            <DialogDescription>
              Add a talk to your library so any résumé can reuse it.
            </DialogDescription>
          </DialogHeader>
          <TalkCreateForm onSuccess={() => setCreateOpen(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Talk</DialogTitle>
            <DialogDescription>
              Changes apply to every résumé that uses this talk.
            </DialogDescription>
          </DialogHeader>
          {editing ? <TalkEditForm item={editing} onSuccess={() => setEditing(null)} /> : null}
        </DialogContent>
      </Dialog>
    </EventSourcedListScaffold>
  );
}
