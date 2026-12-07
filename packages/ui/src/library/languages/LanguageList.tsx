import type { ReactNode } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { useAppDb } from "@repo/app-db/react";
import { ADMIN_LIST_PER_PAGE } from "@repo/app-db/query/list-query";
import { deleteWithReferences } from "@repo/app-db/rows/library-resolve";
import { useResumeFilter } from "@/components/library/resume-filter/use-resume-filter";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ResumeLanguage } from "@repo/app-db/schemas";
import { RouterPendingComponent } from "@repo/libs/tanstack/router/RouterPendingComponent";
import { count, inArray, useLiveQuery } from "@tanstack/react-db";
import { Globe, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { createSortableColumns } from "@repo/libs/tanstack/db/sortable-columns";
import { formatLocaleDate } from "@repo/utils/date-helpers";
import { EntityViewToggle } from "@/components/library/EntityViewToggle";
import { EventSourcedListScaffold } from "@/components/library/EventSourcedListScaffold";
import { EventSourcedSortToolbar } from "@/components/library/EventSourcedSortToolbar";
import { LibraryEmpty } from "@/components/library/LibraryEmpty";
import { LibraryEntityCard, LibraryEntityCardGrid } from "@/components/library/LibraryEntityCard";
import { ResponsiveEntityTable } from "@/components/library/ResponsiveEntityTable";
import { RowActionButtons } from "@/components/library/RowActionButtons";
import { TruncatedWithTooltip } from "@/components/library/TruncatedWithTooltip";
import {
  listOffset,
  listOrderByRef,
  listSortDirection,
  orIlike,
  totalPagesFromCount,
} from "@repo/app-db/query/list-query";
import { unwrapUnknownError } from "@repo/utils/errors";
import { LanguageCreateForm, LanguageCreateFormDialog } from "./LanguageCreateForm";
import { LanguageEditForm } from "./LanguageEditForm";

const ROUTE_ID = "/_dashboard/languages/" as const;
const routeApi = getRouteApi(ROUTE_ID);

export function LanguageList({ extraActions }: { extraActions?: ReactNode }) {
  const db = useAppDb();
  const { page = 1, q = "", view, sortBy, sortDirection } = routeApi.useSearch();
  const tableView = view === "table";
  const resumeFilter = useResumeFilter(ROUTE_ID);
  const libraryIds = resumeFilter.libraryIds("languages");
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<ResumeLanguage | null>(null);

  const keyword = q.trim();
  const offset = listOffset(page);

  const sortDir = listSortDirection(sortDirection);
  const filters = (
    <>
      <EventSourcedSortToolbar
        collection={db.collections.resumeLanguage}
        sortableColumns={createSortableColumns(db.collections.resumeLanguage, [
          { value: "name", label: "Name" },
          { value: "proficiency", label: "Proficiency" },
          { value: "updatedAt", label: "Updated" },
        ])}
        defaultSortBy="updatedAt"
      />
      <EntityViewToggle dataTest="languages-view-toggle" />
    </>
  );

  const { data: items, isLoading } = useLiveQuery(
    (query) => {
      const all = query.from({ row: db.collections.resumeLanguage });
      const base = libraryIds ? all.where(({ row }) => inArray(row.id, libraryIds)) : all;
      const filtered = keyword
        ? base.where(({ row }) => orIlike(keyword, row.name, row.proficiency, row.searchableText))
        : base;
      return filtered
        .orderBy(({ row }) => listOrderByRef(row, sortBy, "updatedAt"), sortDir)
        .limit(ADMIN_LIST_PER_PAGE)
        .offset(offset);
    },
    [keyword, offset, sortBy, sortDir, libraryIds?.join(",")],
  );

  const { data: totals } = useLiveQuery(
    (query) => {
      const all = query.from({ row: db.collections.resumeLanguage });
      const base = libraryIds ? all.where(({ row }) => inArray(row.id, libraryIds)) : all;
      const filtered = keyword
        ? base.where(({ row }) => orIlike(keyword, row.name, row.proficiency, row.searchableText))
        : base;
      return filtered.select(({ row }) => ({ total: count(row.id) }));
    },
    [keyword, libraryIds?.join(",")],
  );

  const totalItems = totals?.[0]?.total ?? 0;
  const totalPages = totalPagesFromCount(totalItems);
  const hasSearch = keyword.length > 0 || resumeFilter.active;

  function handleDelete(id: string) {
    try {
      deleteWithReferences(db, "resumeLanguage", id);
      toast.success("Language deleted");
    } catch (err: unknown) {
      toast.error("Failed to delete", { description: unwrapUnknownError(err).message });
    }
  }

  const actions = (
    <>
      {extraActions}
      <Button
        variant="outline"
        size="sm"
        onClick={() => setCreateOpen(true)}
        data-test="add-languages-btn"
      >
        <Plus className="mr-1 size-4" /> Add
      </Button>
    </>
  );

  if (isLoading) {
    return (
      <EventSourcedListScaffold
        routeID={ROUTE_ID}
        resumeFilter
        title="Languages"
        description="Languages in your local library (not yet attached to a résumé)."
        searchPlaceholder="Search languages…"
        actions={actions}
        filters={filters}
        dataTest="languages-list-page"
      >
        <RouterPendingComponent />
      </EventSourcedListScaffold>
    );
  }

  if (items.length === 0) {
    return (
      <EventSourcedListScaffold
        routeID={ROUTE_ID}
        resumeFilter
        title="Languages"
        description="Languages in your local library (not yet attached to a résumé)."
        searchPlaceholder="Search languages…"
        totalPages={0}
        actions={actions}
        filters={filters}
        dataTest="languages-list-page"
      >
        <LibraryEmpty
          icon={Globe}
          title="No Languages Yet"
          description="You haven't added any languages yet. Create your first entry to get started."
          actionLabel="Create Language"
          onAction={() => setCreateOpen(true)}
          hasSearch={hasSearch}
          onClearSearch={resumeFilter.clearAll}
          dataTest="languages-empty"
        />
        <LanguageCreateFormDialog open={createOpen} setOpen={setCreateOpen} />
      </EventSourcedListScaffold>
    );
  }

  return (
    <EventSourcedListScaffold
      routeID={ROUTE_ID}
      resumeFilter
      title="Languages"
      description="Languages in your local library (not yet attached to a résumé)."
      searchPlaceholder="Search languages…"
      totalPages={totalPages}
      actions={actions}
      filters={filters}
      dataTest="languages-list-page"
    >
      {tableView ? (
        <ResponsiveEntityTable
          rows={items}
          defaultSortBy="updatedAt"
          tableClassName="table-fixed"
          columns={[
            {
              id: "name",
              header: "Name",
              headClassName: "w-[30%]",
              className: "max-w-0 w-[30%]",
              cell: (row) => (
                <span className="block truncate font-medium">
                  {row.name || "Untitled language"}
                </span>
              ),
            },
            {
              id: "proficiency",
              header: "Proficiency",
              headClassName: "w-[24%]",
              className: "max-w-0 w-[24%]",
              cell: (row) =>
                row.proficiency ? (
                  <TruncatedWithTooltip text={row.proficiency} />
                ) : (
                  <span className="text-muted-foreground">—</span>
                ),
            },
            {
              id: "updatedAt",
              header: "Updated",
              headClassName: "w-[14%]",
              className: "w-[14%] whitespace-nowrap",
              cell: (row) => formatLocaleDate(row.updatedAt),
            },
          ]}
          mobileTitle={(row) => row.name || "Untitled language"}
          mobileSubtitle={(row) => row.proficiency}
          dataTest="languages-table"
          actions={(row) => (
            <RowActionButtons
              onEdit={() => setEditing(row)}
              onDelete={() => handleDelete(row.id)}
            />
          )}
        />
      ) : (
        <LibraryEntityCardGrid dataTest="languages-table">
          {items.map((row) => (
            <LibraryEntityCard
              key={row.id}
              id={row.id}
              icon={Globe}
              title={row.name}
              subtitle={row.proficiency}
              sortOrder={row.sortOrder}
              updatedAt={row.updatedAt}
              onEdit={() => setEditing(row)}
              onDelete={() => handleDelete(row.id)}
            />
          ))}
        </LibraryEntityCardGrid>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New Language</DialogTitle>
            <DialogDescription>
              Add a language to your library so any résumé can reuse it.
            </DialogDescription>
          </DialogHeader>
          <LanguageCreateForm onSuccess={() => setCreateOpen(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Language</DialogTitle>
            <DialogDescription>
              Changes apply to every résumé that uses this language.
            </DialogDescription>
          </DialogHeader>
          {editing ? <LanguageEditForm item={editing} onSuccess={() => setEditing(null)} /> : null}
        </DialogContent>
      </Dialog>
    </EventSourcedListScaffold>
  );
}
