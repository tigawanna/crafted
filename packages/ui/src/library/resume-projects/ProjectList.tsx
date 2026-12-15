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
import { FolderKanban } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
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
import { unwrapUnknownError } from "@repo/utils/errors";
import { adoptSavedProjects } from "@repo/app-db/rows/adopt-saved-projects";
import { ProjectCreateForm } from "./ProjectCreateForm";
import { ProjectEditForm } from "./ProjectEditForm";
import { ProjectListItems } from "./ProjectListItems";
import { LibraryListActions } from "../LibraryListActions";
import { useOpenRow } from "../open-row/use-open-row";

const ROUTE_ID = "/_dashboard/resume-projects/" as const;
const routeApi = getRouteApi(ROUTE_ID);

export function ProjectList({ extraActions }: { extraActions?: ReactNode }) {
  const db = useAppDb();

  useEffect(() => {
    adoptSavedProjects(db);
  }, [db]);

  const { page = 1, q = "", view, sortBy, sortDirection } = routeApi.useSearch();
  const tableView = view === "table";
  const resumeFilter = useResumeFilter(ROUTE_ID);
  const libraryIds = resumeFilter.libraryIds("projects");
  const [createOpen, setCreateOpen] = useState(false);
  const { editing, setEditing } = useOpenRow({ collection: db.collections.resumeProject });

  const keyword = q.trim();
  const offset = listOffset(page);

  const sortDir = listSortDirection(sortDirection);
  const filters = (
    <>
      <EventSourcedSortToolbar
        collection={db.collections.resumeProject}
        sortableColumns={createSortableColumns(db.collections.resumeProject, [
          { value: "name", label: "Name" },
          { value: "description", label: "Description" },
          { value: "tech", label: "Tech" },
          { value: "updatedAt", label: "Updated" },
        ])}
        defaultSortBy="updatedAt"
      />
      <EntityViewToggle dataTest="resume-projects-view-toggle" />
    </>
  );

  function filteredRows(query: InitialQueryBuilder) {
    const all = query.from({ row: db.collections.resumeProject });
    const base = libraryIds ? all.where(({ row }) => inArray(row.id, libraryIds)) : all;
    return keyword
      ? base.where(({ row }) =>
          orIlike(
            keyword,
            row.name,
            row.url,
            row.homepageUrl,
            row.description,
            row.tech,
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
      deleteWithReferences(db, "resumeProject", id);
      toast.success("Project deleted");
    } catch (err: unknown) {
      toast.error("Failed to delete", { description: unwrapUnknownError(err).message });
    }
  }

  const actions = (
    <LibraryListActions
      extraActions={extraActions}
      onAdd={() => setCreateOpen(true)}
      dataTest="add-resume-projects-btn"
    />
  );

  let body: ReactNode;
  if (isLoading) {
    body = <RouterPendingComponent />;
  } else if (items.length === 0) {
    body = (
      <LibraryEmpty
        icon={FolderKanban}
        title="No Projects Yet"
        description="You haven't added any projects yet. Create your first entry to get started."
        actionLabel="Create Project"
        onAction={() => setCreateOpen(true)}
        hasSearch={hasSearch}
        onClearSearch={resumeFilter.clearAll}
        dataTest="resume-projects-empty"
      />
    );
  } else {
    body = (
      <ProjectListItems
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
      title="Projects"
      description="Projects in your local library."
      searchPlaceholder="Search projects…"
      totalPages={isLoading ? undefined : totalPages}
      actions={actions}
      filters={filters}
      dataTest="resume-projects-list-page"
    >
      {body}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New Project</DialogTitle>
            <DialogDescription>
              Add a project to your library so any résumé can reuse it.
            </DialogDescription>
          </DialogHeader>
          <ProjectCreateForm onSuccess={() => setCreateOpen(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Project</DialogTitle>
            <DialogDescription>
              Changes apply to every résumé that uses this project.
            </DialogDescription>
          </DialogHeader>
          {editing ? <ProjectEditForm item={editing} onSuccess={() => setEditing(null)} /> : null}
        </DialogContent>
      </Dialog>
    </EventSourcedListScaffold>
  );
}
