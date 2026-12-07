import type { ReactNode } from "react";
import { useAppDb, useAppDbUserId } from "@repo/app-db/react";
import { ADMIN_LIST_PER_PAGE } from "@repo/app-db/query/list-query";
import { deleteWithReferences } from "@repo/app-db/rows/library-resolve";
import { usePageSearchQuery } from "@/components/search/use-page-search-query";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Resume } from "@repo/app-db/schemas";
import { RouterPendingComponent } from "@repo/libs/tanstack/router/RouterPendingComponent";
import { getResumeCardDisplayName } from "@repo/utils/resume-display-name";
import { formatLocaleDate } from "@repo/utils/date-helpers";
import { unwrapUnknownError } from "@repo/utils/errors";
import { count, useLiveQuery } from "@tanstack/react-db";
import { useNavigate, getRouteApi } from "@tanstack/react-router";
import { FileText, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { createSortableColumns } from "@repo/libs/tanstack/db/sortable-columns";
import { cloneResume } from "@repo/app-db/resume/clone-resume";
import { isCreditDenial, isPremiumRequiredDenial } from "@repo/app-db/resume/credit-gate";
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
import { usePersistedListTablePrefs } from "../use-persisted-list-table-prefs";
import { ResumeCreateFormDialog } from "./ResumeCreateForm";
import { ResumeEditForm } from "./ResumeEditForm";

const ROUTE_ID = "/_dashboard/resumes/" as const;
const routeApi = getRouteApi(ROUTE_ID);

export function ResumeList({ extraActions }: { extraActions?: ReactNode }) {
  const db = useAppDb();
  const ownerId = useAppDbUserId();
  const navigate = useNavigate();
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

  const { data: items, isLoading } = useLiveQuery(
    (query) => {
      const base = query.from({ row: db.collections.resume });
      const filtered = keyword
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
      return filtered
        .orderBy(({ row }) => listOrderByRef(row, sortBy, "updatedAt"), sortDir)
        .limit(ADMIN_LIST_PER_PAGE)
        .offset(offset);
    },
    [keyword, offset, sortBy, sortDir],
  );

  const { data: totals } = useLiveQuery(
    (query) => {
      const base = query.from({ row: db.collections.resume });
      const filtered = keyword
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
      return filtered.select(({ row }) => ({ total: count(row.id) }));
    },
    [keyword],
  );

  const totalItems = totals?.[0]?.total ?? 0;
  const totalPages = totalPagesFromCount(totalItems);
  const hasSearch = keyword.length > 0;

  function handleDelete(id: string) {
    try {
      deleteWithReferences(db, "resume", id);
      toast.success("Résumé deleted");
    } catch (err: unknown) {
      toast.error("Failed to delete", { description: unwrapUnknownError(err).message });
    }
  }

  async function handleClone(sourceId: string) {
    const userId = ownerId;
    if (!userId) {
      toast.error("You must be signed in to clone a résumé");
      return;
    }
    try {
      const result = await cloneResume(db, sourceId);
      toast.success("Résumé cloned");
      void navigate({
        to: "/resumes/$resumeId",
        params: { resumeId: result.resumeId },
        search: { tab: "edit" },
      });
    } catch (err: unknown) {
      // The guard already opened the out-of-credits dialog.
      if (isCreditDenial(err) || isPremiumRequiredDenial(err)) return;
      toast.error("Failed to clone résumé", { description: unwrapUnknownError(err).message });
    }
  }

  const actions = (
    <>
      {extraActions}
      <Button
        variant="outline"
        size="sm"
        onClick={() => setCreateOpen(true)}
        data-test="add-resumes-btn"
      >
        <Plus className="mr-1 size-4" /> Add
      </Button>
    </>
  );

  if (isLoading) {
    return (
      <EventSourcedListScaffold
        routeID={ROUTE_ID}
        title="Résumés"
        description="Local-first résumés stored in your event-sourced collection."
        searchPlaceholder="Search résumés…"
        actions={actions}
        filters={filters}
        dataTest="resumes-list-page"
      >
        <RouterPendingComponent />
      </EventSourcedListScaffold>
    );
  }

  if (items.length === 0) {
    return (
      <EventSourcedListScaffold
        routeID={ROUTE_ID}
        title="Résumés"
        description="Local-first résumés stored in your event-sourced collection."
        searchPlaceholder="Search résumés…"
        totalPages={0}
        actions={actions}
        filters={filters}
        dataTest="resumes-list-page"
      >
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
        <ResumeCreateFormDialog open={createOpen} setOpen={setCreateOpen} />
      </EventSourcedListScaffold>
    );
  }

  return (
    <EventSourcedListScaffold
      routeID={ROUTE_ID}
      title="Résumés"
      description="Local-first résumés stored in your event-sourced collection."
      searchPlaceholder="Search résumés…"
      totalPages={totalPages}
      actions={actions}
      filters={filters}
      dataTest="resumes-list-page"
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
                <span className="block truncate font-medium">{getResumeCardDisplayName(row)}</span>
              ),
            },
            {
              id: "headline",
              header: "Headline",
              headClassName: "w-[24%]",
              className: "max-w-0 w-[24%]",
              cell: (row) =>
                row.headline ? (
                  <TruncatedWithTooltip text={row.headline} />
                ) : (
                  <span className="text-muted-foreground">—</span>
                ),
            },
            {
              id: "fullName",
              header: "Full Name",
              hideOnMobile: true,
              headClassName: "w-[20%]",
              className: "max-w-0 w-[20%]",
              cell: (row) =>
                row.fullName ? (
                  <TruncatedWithTooltip text={row.fullName} />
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
          mobileTitle={(row) => getResumeCardDisplayName(row)}
          mobileSubtitle={(row) => row.headline}
          dataTest="resumes-table"
          actions={(row) => (
            <RowActionButtons
              onEdit={() => setEditing(row)}
              onDelete={() => handleDelete(row.id)}
              onClone={() => handleClone(row.id)}
              onNavigateToDetails={() =>
                void navigate({
                  to: "/resumes/$resumeId",
                  params: { resumeId: row.id },
                  search: { tab: "edit" },
                })
              }
            />
          )}
        />
      ) : (
        <LibraryEntityCardGrid dataTest="resumes-table">
          {items.map((row) => (
            <LibraryEntityCard
              key={row.id}
              id={row.id}
              icon={FileText}
              title={getResumeCardDisplayName(row)}
              subtitle={row.headline}
              identity={row.fullName}
              updatedAt={row.updatedAt}
              onClick={() =>
                void navigate({
                  to: "/resumes/$resumeId",
                  params: { resumeId: row.id },
                  search: { tab: "edit" },
                })
              }
              onEdit={() => setEditing(row)}
              onDelete={() => handleDelete(row.id)}
              onClone={() => handleClone(row.id)}
              onNavigateToDetails={() =>
                void navigate({
                  to: "/resumes/$resumeId",
                  params: { resumeId: row.id },
                  search: { tab: "edit" },
                })
              }
            />
          ))}
        </LibraryEntityCardGrid>
      )}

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
