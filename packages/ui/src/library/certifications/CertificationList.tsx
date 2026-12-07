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
import type { ResumeCertification } from "@repo/app-db/schemas";
import { RouterPendingComponent } from "@repo/libs/tanstack/router/RouterPendingComponent";
import { count, inArray, useLiveQuery } from "@tanstack/react-db";
import { Award, Plus } from "lucide-react";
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
import { CertificationCreateForm, CertificationCreateFormDialog } from "./CertificationCreateForm";
import { CertificationEditForm } from "./CertificationEditForm";

const ROUTE_ID = "/_dashboard/certifications/" as const;
const routeApi = getRouteApi(ROUTE_ID);

export function CertificationList({ extraActions }: { extraActions?: ReactNode }) {
  const db = useAppDb();
  const { page = 1, q = "", view, sortBy, sortDirection } = routeApi.useSearch();
  const tableView = view === "table";
  const resumeFilter = useResumeFilter(ROUTE_ID);
  const libraryIds = resumeFilter.libraryIds("certifications");
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<ResumeCertification | null>(null);

  const keyword = q.trim();
  const offset = listOffset(page);

  const sortDir = listSortDirection(sortDirection);
  const filters = (
    <>
      <EventSourcedSortToolbar
        collection={db.collections.resumeCertification}
        sortableColumns={createSortableColumns(db.collections.resumeCertification, [
          { value: "name", label: "Name" },
          { value: "issuer", label: "Issuer" },
          { value: "date", label: "Date" },
          { value: "updatedAt", label: "Updated" },
        ])}
        defaultSortBy="updatedAt"
      />
      <EntityViewToggle dataTest="certifications-view-toggle" />
    </>
  );

  const { data: items, isLoading } = useLiveQuery(
    (query) => {
      const all = query.from({ row: db.collections.resumeCertification });
      const base = libraryIds ? all.where(({ row }) => inArray(row.id, libraryIds)) : all;
      const filtered = keyword
        ? base.where(({ row }) =>
            orIlike(keyword, row.name, row.issuer, row.date, row.url, row.searchableText),
          )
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
      const all = query.from({ row: db.collections.resumeCertification });
      const base = libraryIds ? all.where(({ row }) => inArray(row.id, libraryIds)) : all;
      const filtered = keyword
        ? base.where(({ row }) =>
            orIlike(keyword, row.name, row.issuer, row.date, row.url, row.searchableText),
          )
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
      deleteWithReferences(db, "resumeCertification", id);
      toast.success("Certification deleted");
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
        data-test="add-certifications-btn"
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
        title="Certifications"
        description="Certifications in your local library."
        searchPlaceholder="Search certifications…"
        actions={actions}
        filters={filters}
        dataTest="certifications-list-page"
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
        title="Certifications"
        description="Certifications in your local library."
        searchPlaceholder="Search certifications…"
        totalPages={0}
        actions={actions}
        filters={filters}
        dataTest="certifications-list-page"
      >
        <LibraryEmpty
          icon={Award}
          title="No Certifications Yet"
          description="You haven't added any certifications yet. Create your first entry to get started."
          actionLabel="Create Certification"
          onAction={() => setCreateOpen(true)}
          hasSearch={hasSearch}
          onClearSearch={resumeFilter.clearAll}
          dataTest="certifications-empty"
        />
        <CertificationCreateFormDialog open={createOpen} setOpen={setCreateOpen} />
      </EventSourcedListScaffold>
    );
  }

  return (
    <EventSourcedListScaffold
      routeID={ROUTE_ID}
      resumeFilter
      title="Certifications"
      description="Certifications in your local library."
      searchPlaceholder="Search certifications…"
      totalPages={totalPages}
      actions={actions}
      filters={filters}
      dataTest="certifications-list-page"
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
                  {row.name || "Untitled certification"}
                </span>
              ),
            },
            {
              id: "issuer",
              header: "Issuer",
              headClassName: "w-[24%]",
              className: "max-w-0 w-[24%]",
              cell: (row) =>
                row.issuer ? (
                  <TruncatedWithTooltip text={row.issuer} />
                ) : (
                  <span className="text-muted-foreground">—</span>
                ),
            },
            {
              id: "date",
              header: "Date",
              headClassName: "w-[14%]",
              className: "w-[14%] whitespace-nowrap",
              cell: (row) => (row.date ? formatLocaleDate(row.date) : "—"),
            },
            {
              id: "updatedAt",
              header: "Updated",
              headClassName: "w-[14%]",
              className: "w-[14%] whitespace-nowrap",
              cell: (row) => formatLocaleDate(row.updatedAt),
            },
          ]}
          mobileTitle={(row) => row.name || "Untitled certification"}
          mobileSubtitle={(row) => row.issuer}
          dataTest="certifications-table"
          actions={(row) => (
            <RowActionButtons
              onEdit={() => setEditing(row)}
              onDelete={() => handleDelete(row.id)}
            />
          )}
        />
      ) : (
        <LibraryEntityCardGrid dataTest="certifications-table">
          {items.map((row) => (
            <LibraryEntityCard
              key={row.id}
              id={row.id}
              icon={Award}
              title={row.name}
              subtitle={row.issuer}
              dateRange={row.date}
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
            <DialogTitle>New Certification</DialogTitle>
            <DialogDescription>
              Add a certification to your library so any résumé can reuse it.
            </DialogDescription>
          </DialogHeader>
          <CertificationCreateForm onSuccess={() => setCreateOpen(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Certification</DialogTitle>
            <DialogDescription>
              Changes apply to every résumé that uses this certification.
            </DialogDescription>
          </DialogHeader>
          {editing ? (
            <CertificationEditForm item={editing} onSuccess={() => setEditing(null)} />
          ) : null}
        </DialogContent>
      </Dialog>
    </EventSourcedListScaffold>
  );
}
