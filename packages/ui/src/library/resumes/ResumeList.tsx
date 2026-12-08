import type { ReactNode } from "react";
import { useAppDb } from "@repo/app-db/react";
import { ADMIN_LIST_PER_PAGE } from "@repo/app-db/query/list-query";
import { usePageSearchQuery } from "@/components/search/use-page-search-query";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Resume } from "@repo/app-db/schemas";
import { RouterPendingComponent } from "@repo/libs/tanstack/router/RouterPendingComponent";
import type { InitialQueryBuilder } from "@tanstack/db";
import { count, useLiveQuery } from "@tanstack/react-db";
import { getRouteApi } from "@tanstack/react-router";
import { FileText } from "lucide-react";
import { useState } from "react";
import { createSortableColumns } from "@repo/libs/tanstack/db/sortable-columns";
import { EntityViewToggle } from "@/components/library/EntityViewToggle";
import { EventSourcedListScaffold } from "@/components/library/EventSourcedListScaffold";
import { EventSourcedSortToolbar } from "@/components/library/EventSourcedSortToolbar";
import { LibraryEmpty } from "@/components/library/LibraryEmpty";
import {
  listOffset,
  listOrderByRef,
  listSortDirection,
  orIlike,
  totalPagesFromCount,
} from "@repo/app-db/query/list-query";
import { usePersistedListTablePrefs } from "../use-persisted-list-table-prefs";
import { ResumeCreateFormDialog } from "./ResumeCreateForm";
import { ResumeEditForm } from "./ResumeEditForm";
import { ResumeListItems } from "./ResumeListItems";
import { useResumeRowActions } from "./use-resume-row-actions";
import { LibraryListActions } from "../LibraryListActions";

const ROUTE_ID = "/_dashboard/resumes/" as const;
const routeApi = getRouteApi(ROUTE_ID);

export function ResumeList({ extraActions }: { extraActions?: ReactNode }) {
  const db = useAppDb();
  const { handleDelete, handleClone } = useResumeRowActions();
  const search = routeApi.useSearch();
  const { page = 1, q = "", view, sortBy, sortDirection } = search;
  const tableView = view === "table";
  const { clearSearch } = usePageSearchQuery(ROUTE_ID);
  usePersistedListTablePrefs(db, "resumes", search);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Resume | null>(null);

  const keyword = q.trim();
  const offset = listOffset(page);

  const sortDir = listSortDirection(sortDirection);
  const filters = (
    <>
      <EventSourcedSortToolbar
        collection={db.collections.resume}
        sortableColumns={createSortableColumns(db.collections.resume, [
          { value: "name", label: "Name" },
          { value: "headline", label: "Headline" },
          { value: "fullName", label: "Full Name" },
          { value: "updatedAt", label: "Updated" },
        ])}
        defaultSortBy="updatedAt"
      />
      <EntityViewToggle dataTest="resumes-view-toggle" />
    </>
  );

  function filteredRows(query: InitialQueryBuilder) {
    const base = query.from({ row: db.collections.resume });
    return keyword
      ? base.where(({ row }) =>
          orIlike(
            keyword,
            row.name,
            row.fullName,
            row.headline,
            row.description,
            row.searchableText,
          ),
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
    [keyword, offset, sortBy, sortDir],
  );

  const { data: totals } = useLiveQuery(
    (query) => {
      return filteredRows(query).select(({ row }) => ({ total: count(row.id) }));
    },
    [keyword],
  );

  const totalItems = totals?.[0]?.total ?? 0;
  const totalPages = totalPagesFromCount(totalItems);
  const hasSearch = keyword.length > 0;

  const actions = (
    <LibraryListActions
      extraActions={extraActions}
      onAdd={() => setCreateOpen(true)}
      dataTest="add-resumes-btn"
    />
  );

  let body: ReactNode;
  if (isLoading) {
    body = <RouterPendingComponent />;
  } else if (items.length === 0) {
    body = (
      <LibraryEmpty
        icon={FileText}
        title="No Résumés Yet"
        description="Create a résumé shell locally. Section library items (experience, education, …) live under Resume Data."
        actionLabel="Create Résumé"
        onAction={() => setCreateOpen(true)}
        hasSearch={hasSearch}
        onClearSearch={clearSearch}
        dataTest="resumes-empty"
      />
    );
  } else {
    body = (
      <ResumeListItems
        items={items}
        tableView={tableView}
        onEdit={setEditing}
        onDelete={handleDelete}
        onClone={(id) => void handleClone(id)}
      />
    );
  }

  return (
    <EventSourcedListScaffold
      routeID={ROUTE_ID}
      title="Résumés"
      description="Local-first résumés stored in your event-sourced collection."
      searchPlaceholder="Search résumés…"
      totalPages={isLoading ? undefined : totalPages}
      actions={actions}
      filters={filters}
      dataTest="resumes-list-page"
    >
      {body}

      <ResumeCreateFormDialog open={createOpen} setOpen={setCreateOpen} />

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Résumé</DialogTitle>
            <DialogDescription>Update the details of this résumé.</DialogDescription>
          </DialogHeader>
          {editing ? <ResumeEditForm item={editing} onSuccess={() => setEditing(null)} /> : null}
        </DialogContent>
      </Dialog>
    </EventSourcedListScaffold>
  );
}
