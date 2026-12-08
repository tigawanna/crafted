import { useAppDb } from "@repo/app-db/react";
import { ADMIN_LIST_PER_PAGE } from "@repo/app-db/query/list-query";
import { usePageSearchQuery } from "@/components/search/use-page-search-query";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { deleteJob } from "@repo/app-db/rows/jobs/job-rows";
import type { Job } from "@repo/app-db/schemas";
import { RouterPendingComponent } from "@repo/libs/tanstack/router/RouterPendingComponent";
import { createSortableColumns } from "@repo/libs/tanstack/db/sortable-columns";
import { unwrapUnknownError } from "@repo/utils/errors";
import type { InitialQueryBuilder } from "@tanstack/db";
import { count, useLiveQuery } from "@tanstack/react-db";
import { getRouteApi } from "@tanstack/react-router";
import { Briefcase, Download } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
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
import { usePersistedListTablePrefs } from "@/components/library/use-persisted-list-table-prefs";
import { JobCreateForm } from "./JobCreateForm";
import { JobEditForm } from "./JobEditForm";
import { JobImportFromResumesDialog } from "./JobImportFromResumesDialog";
import { LibraryListActions } from "../LibraryListActions";
import { JobListItems } from "./JobListItems";

const ROUTE_ID = "/_dashboard/jobs/" as const;
const routeApi = getRouteApi(ROUTE_ID);

export function JobList() {
  const db = useAppDb();
  const search = routeApi.useSearch();
  const { page = 1, q = "", sortBy, sortDirection } = search;
  const view = search.view === "table" ? "table" : "cards";
  const { clearSearch } = usePageSearchQuery(ROUTE_ID);
  usePersistedListTablePrefs(db, "jobs", search);
  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<Job | null>(null);

  const keyword = q.trim();
  const offset = listOffset(page);
  const sortDir = listSortDirection(sortDirection);

  const filters = (
    <>
      <EventSourcedSortToolbar
        collection={db.collections.job}
        sortableColumns={createSortableColumns(db.collections.job, [
          { value: "company", label: "Company" },
          { value: "title", label: "Title" },
          { value: "status", label: "Status" },
          { value: "hourlyMinCents", label: "Hourly pay" },
          { value: "location", label: "Location" },
          { value: "updatedAt", label: "Updated" },
        ])}
        defaultSortBy="updatedAt"
      />
      <EntityViewToggle dataTest="jobs-view-toggle" />
    </>
  );

  function filteredRows(query: InitialQueryBuilder) {
    const base = query.from({ row: db.collections.job });
    return keyword
      ? base.where(({ row }) =>
          orIlike(
            keyword,
            row.company,
            row.title,
            row.location,
            row.payRate,
            row.status,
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

  function handleDelete(id: string) {
    try {
      deleteJob(db, id);
      toast.success("Job deleted");
    } catch (err: unknown) {
      toast.error("Failed to delete", { description: unwrapUnknownError(err).message });
    }
  }

  const actions = (
    <LibraryListActions
      extraActions={
        <Button
          variant="outline"
          size="sm"
          onClick={() => setImportOpen(true)}
          data-test="import-jobs-from-resumes-btn"
        >
          <Download className="mr-1 size-4" /> From résumés
        </Button>
      }
      onAdd={() => setCreateOpen(true)}
      dataTest="add-jobs-btn"
    />
  );

  let body: ReactNode;
  if (isLoading) {
    body = <RouterPendingComponent />;
  } else if (items.length === 0) {
    body = (
      <LibraryEmpty
        icon={Briefcase}
        title="No jobs yet"
        description="Paste a job description to track a posting. Company, title and the rest are optional."
        actionLabel="Add job"
        onAction={() => setCreateOpen(true)}
        hasSearch={hasSearch}
        onClearSearch={clearSearch}
        dataTest="jobs-empty"
      />
    );
  } else {
    body = <JobListItems items={items} view={view} onEdit={setEditing} onDelete={handleDelete} />;
  }

  return (
    <EventSourcedListScaffold
      routeID={ROUTE_ID}
      title="Jobs"
      description="Track postings independently from résumés. Attach one when you tailor."
      searchPlaceholder="Search jobs…"
      totalPages={isLoading ? undefined : totalPages}
      actions={actions}
      filters={filters}
      dataTest="jobs-list-page"
    >
      {body}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>New job</DialogTitle>
            <DialogDescription>
              Save a job posting so you can tailor résumés against it.
            </DialogDescription>
          </DialogHeader>
          <JobCreateForm onSuccess={() => setCreateOpen(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit job</DialogTitle>
            <DialogDescription>Update the details and status of this job.</DialogDescription>
          </DialogHeader>
          {editing ? <JobEditForm item={editing} onSuccess={() => setEditing(null)} /> : null}
        </DialogContent>
      </Dialog>
      <JobImportFromResumesDialog open={importOpen} onOpenChange={setImportOpen} />
    </EventSourcedListScaffold>
  );
}
