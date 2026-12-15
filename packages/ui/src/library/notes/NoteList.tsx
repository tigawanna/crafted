/* Notes library list: search, sort, cards/table, create and edit dialogs over the host AppDb. */
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import {
  listOffset,
  listOrderByRef,
  listSortDirection,
  orIlike,
  totalPagesFromCount,
} from "@repo/app-db/query/list-query";
import { useAppDb } from "@repo/app-db/react";
import { deleteWithReferences } from "@repo/app-db/rows/library-resolve";
import { createSortableColumns } from "@repo/libs/tanstack/db/sortable-columns";
import { RouterPendingComponent } from "@repo/libs/tanstack/router/RouterPendingComponent";
import { unwrapUnknownError } from "@repo/utils/errors";
import type { InitialQueryBuilder } from "@tanstack/db";
import { count, inArray, useLiveQuery } from "@tanstack/react-db";
import { getRouteApi } from "@tanstack/react-router";
import { Notebook, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ADMIN_LIST_PER_PAGE } from "../../pagination/constants";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../ui/dialog";
import { Button } from "../../ui/button";
import { EntityViewToggle } from "../EntityViewToggle";
import { EventSourcedListScaffold } from "../EventSourcedListScaffold";
import { EventSourcedSortToolbar } from "../EventSourcedSortToolbar";
import { LibraryEmpty } from "../LibraryEmpty";
import { useResumeFilter } from "../resume-filter/use-resume-filter";
import { NoteCreateFormDialog } from "./NoteCreateForm";
import { NoteEditForm } from "./NoteEditForm";
import { NoteListItems } from "./NoteListItems";
import { useOpenRow } from "../open-row/use-open-row";

/** Web and desktop both mount this list at `/_dashboard/notes/`. */
const ROUTE_ID = "/_dashboard/notes/" as const;
const routeApi = getRouteApi(ROUTE_ID);

type NoteListProps = {
  /** Host-only buttons beside "Add" (web: legacy import). */
  extraActions?: ReactNode;
};

export function NoteList({ extraActions }: NoteListProps) {
  const db = useAppDb();
  const search = resumeFilteredListSearchSchema.parse(routeApi.useSearch());
  const { page = 1, q = "", view, sortBy, sortDirection } = search;
  const resumeFilter = useResumeFilter(ROUTE_ID);
  const libraryIds = resumeFilter.libraryIds("notes");
  const [createOpen, setCreateOpen] = useState(false);
  const { editing, setEditing } = useOpenRow({ collection: db.collections.resumeNote });

  const keyword = q.trim();
  const offset = listOffset(page);
  const sortDir = listSortDirection(sortDirection);

  function filteredNotes(query: InitialQueryBuilder) {
    const all = query.from({ row: db.collections.resumeNote });
    const base = libraryIds ? all.where(({ row }) => inArray(row.id, libraryIds)) : all;
    return keyword
      ? base.where(({ row }) => orIlike(keyword, row.label, row.text, row.searchableText))
      : base;
  }

  const { data: items, isLoading } = useLiveQuery(
    (query) =>
      filteredNotes(query)
        .orderBy(({ row }) => listOrderByRef(row, sortBy, "updatedAt"), sortDir)
        .limit(ADMIN_LIST_PER_PAGE)
        .offset(offset),
    [keyword, offset, sortBy, sortDir, libraryIds?.join(",")],
  );

  const { data: totals } = useLiveQuery(
    (query) => filteredNotes(query).select(({ row }) => ({ total: count(row.id) })),
    [keyword, libraryIds?.join(",")],
  );

  function handleDelete(id: string) {
    try {
      deleteWithReferences(db, "resumeNote", id);
      toast.success("Note deleted");
    } catch (err: unknown) {
      toast.error("Failed to delete", { description: unwrapUnknownError(err).message });
    }
  }

  const empty = !isLoading && items.length === 0;
  let body: ReactNode;
  if (isLoading) {
    body = <RouterPendingComponent />;
  } else if (empty) {
    body = (
      <LibraryEmpty
        icon={Notebook}
        title="No Notes Yet"
        description="You haven't added any footer notes yet. Use this for a condensed cover letter or other copy that sits at the bottom of the résumé."
        actionLabel="Create Note"
        onAction={() => setCreateOpen(true)}
        hasSearch={keyword.length > 0 || resumeFilter.active}
        onClearSearch={resumeFilter.clearAll}
        dataTest="notes-empty"
      />
    );
  } else {
    body = (
      <NoteListItems
        items={items}
        tableView={view === "table"}
        onEdit={setEditing}
        onDelete={handleDelete}
      />
    );
  }

  return (
    <EventSourcedListScaffold
      routeID={ROUTE_ID}
      resumeFilter
      title="Notes"
      description="Footer copy — condensed cover letters and addenda — in your local library."
      searchPlaceholder="Search notes…"
      totalPages={isLoading ? undefined : totalPagesFromCount(totals?.[0]?.total ?? 0)}
      actions={
        <>
          {extraActions}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCreateOpen(true)}
            data-test="add-notes-btn"
          >
            <Plus className="mr-1 size-4" /> Add
          </Button>
        </>
      }
      filters={
        <>
          <EventSourcedSortToolbar
            collection={db.collections.resumeNote}
            sortableColumns={createSortableColumns(db.collections.resumeNote, [
              { value: "label", label: "Label" },
              { value: "text", label: "Text" },
              { value: "updatedAt", label: "Updated" },
            ])}
            defaultSortBy="updatedAt"
          />
          <EntityViewToggle dataTest="notes-view-toggle" />
        </>
      }
      dataTest="notes-list-page"
    >
      {body}
      <NoteCreateFormDialog open={createOpen} setOpen={setCreateOpen} />
      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Note</DialogTitle>
            <DialogDescription>Update the contents of this note.</DialogDescription>
          </DialogHeader>
          {editing ? <NoteEditForm item={editing} onSuccess={() => setEditing(null)} /> : null}
        </DialogContent>
      </Dialog>
    </EventSourcedListScaffold>
  );
}
