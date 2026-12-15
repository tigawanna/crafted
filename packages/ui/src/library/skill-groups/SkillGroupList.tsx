import type { ReactNode } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { useAppDb } from "@repo/app-db/react";
import { ADMIN_LIST_PER_PAGE } from "@repo/app-db/query/list-query";
import { useResumeFilter } from "@/components/library/resume-filter/use-resume-filter";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RouterPendingComponent } from "@repo/libs/tanstack/router/RouterPendingComponent";
import { unwrapUnknownError } from "@repo/utils/errors";
import { count, inArray, useLiveQuery } from "@tanstack/react-db";
import { deleteWithReferences } from "@repo/app-db/rows/library-resolve";
import { skillsUsedUnderGroup } from "./group-skills";
import { Wrench } from "lucide-react";
import { useState } from "react";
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
import { SkillGroupCreateForm } from "./SkillGroupCreateForm";
import { SkillGroupEditForm } from "./SkillGroupEditForm";
import { SkillGroupListItems, type SkillGroupRow } from "./SkillGroupListItems";
import { LibraryListActions } from "../LibraryListActions";
import { useOpenRow } from "../open-row/use-open-row";

const ROUTE_ID = "/_dashboard/skill-groups/" as const;
const routeApi = getRouteApi(ROUTE_ID);

export function SkillGroupList({ extraActions }: { extraActions?: ReactNode }) {
  const db = useAppDb();
  const { page = 1, q = "", view, sortBy, sortDirection } = routeApi.useSearch();
  const tableView = view === "table";
  const resumeFilter = useResumeFilter(ROUTE_ID);
  const libraryIds = resumeFilter.libraryIds("skillGroups");
  const [createOpen, setCreateOpen] = useState(false);
  const openRow = useOpenRow({ collection: db.collections.resumeSkillGroup });
  const setEditing = openRow.setEditing;

  const keyword = q.trim();
  const offset = listOffset(page);

  const sortDir = listSortDirection(sortDirection);
  const filters = (
    <>
      <EventSourcedSortToolbar
        collection={db.collections.resumeSkillGroup}
        sortableColumns={createSortableColumns(db.collections.resumeSkillGroup, [
          { value: "name", label: "Name" },
          { value: "updatedAt", label: "Updated" },
        ])}
        defaultSortBy="updatedAt"
      />
      <EntityViewToggle dataTest="skill-groups-view-toggle" />
    </>
  );

  const { data: groups, isLoading } = useLiveQuery(
    (query) => {
      const all = query.from({ row: db.collections.resumeSkillGroup });
      const base = libraryIds ? all.where(({ row }) => inArray(row.id, libraryIds)) : all;
      const filtered = keyword
        ? base.where(({ row }) => orIlike(keyword, row.name, row.searchableText))
        : base;
      return filtered
        .orderBy(({ row }) => listOrderByRef(row, sortBy, "updatedAt"), sortDir)
        .limit(ADMIN_LIST_PER_PAGE)
        .offset(offset);
    },
    [keyword, offset, sortBy, sortDir, libraryIds?.join(",")],
  );
  const { data: skillRows } = useLiveQuery(
    (query) => query.from({ skill: db.collections.resumeSkill }),
    [],
  );
  const { data: resumeRows } = useLiveQuery(
    (query) => query.from({ resume: db.collections.resume }),
    [],
  );
  const items: SkillGroupRow[] = groups.map((group) => ({
    ...group,
    skills: skillsUsedUnderGroup(group.id, resumeRows, skillRows),
  }));
  // The open group may be on another page, so its skills are worked out here too.
  const editing: SkillGroupRow | null = openRow.editing
    ? {
        ...openRow.editing,
        skills: skillsUsedUnderGroup(openRow.editing.id, resumeRows, skillRows),
      }
    : null;

  const { data: totals } = useLiveQuery(
    (query) => {
      const all = query.from({ row: db.collections.resumeSkillGroup });
      const base = libraryIds ? all.where(({ row }) => inArray(row.id, libraryIds)) : all;
      const filtered = keyword
        ? base.where(({ row }) => orIlike(keyword, row.name, row.searchableText))
        : base;
      return filtered.select(({ row }) => ({ total: count(row.id) }));
    },
    [keyword, libraryIds?.join(",")],
  );

  const totalItems = totals?.[0]?.total ?? 0;
  const totalPages = totalPagesFromCount(totalItems);
  const hasSearch = keyword.length > 0 || resumeFilter.active;

  function handleDelete(groupId: string) {
    try {
      deleteWithReferences(db, "resumeSkillGroup", groupId);
      toast.success("Skill group deleted");
    } catch (err: unknown) {
      toast.error("Failed to delete", { description: unwrapUnknownError(err).message });
    }
  }

  const actions = (
    <LibraryListActions
      extraActions={extraActions}
      onAdd={() => setCreateOpen(true)}
      dataTest="add-skill-groups-btn"
    />
  );

  let body: ReactNode;
  if (isLoading) {
    body = <RouterPendingComponent />;
  } else if (items.length === 0) {
    body = (
      <LibraryEmpty
        icon={Wrench}
        title="No Skill Groups Yet"
        description="You haven't added any skill groups yet. Create your first group to get started."
        actionLabel="Create Skill Group"
        onAction={() => setCreateOpen(true)}
        hasSearch={hasSearch}
        onClearSearch={resumeFilter.clearAll}
        dataTest="skill-groups-empty"
      />
    );
  } else {
    body = (
      <SkillGroupListItems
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
      title="Skills"
      description="Skill groups in your local library."
      searchPlaceholder="Search skill groups…"
      totalPages={isLoading ? undefined : totalPages}
      actions={actions}
      filters={filters}
      dataTest="skill-groups-list-page"
    >
      {body}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New Skill Group</DialogTitle>
            <DialogDescription>
              Add a skill group to your library so any résumé can reuse it.
            </DialogDescription>
          </DialogHeader>
          <SkillGroupCreateForm onSuccess={() => setCreateOpen(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Skill Group</DialogTitle>
            <DialogDescription>
              Changes apply to every résumé that uses this skill group.
            </DialogDescription>
          </DialogHeader>
          {editing ? (
            <SkillGroupEditForm group={editing} onSuccess={() => setEditing(null)} />
          ) : null}
        </DialogContent>
      </Dialog>
    </EventSourcedListScaffold>
  );
}
