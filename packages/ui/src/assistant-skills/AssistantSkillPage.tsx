import { CatIcon } from "@/components/icon/cat/CatIcon";
import { Button } from "../ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "../ui/sheet";
import { useAppDb } from "@repo/app-db/react";
import { ensureBuiltinAssistantSkills } from "@repo/app-db/rows/assistant-skills/assistant-skill-rows";
import { createSortableColumns } from "@repo/libs/tanstack/db/sortable-columns";
import { RouterPendingComponent } from "@repo/libs/tanstack/router/RouterPendingComponent";
import { eq, useLiveQuery } from "@tanstack/react-db";
import { getRouteApi } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { EntityViewToggle } from "../library/EntityViewToggle";
import { EventSourcedListScaffold } from "../library/EventSourcedListScaffold";
import { EventSourcedSortToolbar } from "../library/EventSourcedSortToolbar";
import { LibraryEmpty } from "../library/LibraryEmpty";
import { usePersistedListTablePrefs } from "../library/use-persisted-list-table-prefs";
import { AssistantSkillEditor } from "./AssistantSkillEditor";
import { SkillCards } from "./list/SkillCards";
import { SkillTable } from "./list/SkillTable";
import { SKILL_DEFAULT_SORT, useSkillPage } from "./list/use-skill-page";

/** Hosts mount this list at the same path, so the route id resolves in web and desktop. */
const Route = getRouteApi("/_dashboard/assistant-skills/");

const ROUTE_ID = "/_dashboard/assistant-skills/" as const;
const TITLE = "Assistant skills";
const DESCRIPTION =
  "Instructions the assistants follow when they rewrite bullets or tailor a résumé. A default skill loads on every chat you pick; attach any skill from the composer for one message.";

type SkillDraft = { kind: "new" } | { kind: "edit"; id: string };

/** The library list pattern (search, sort, cards or table, pages), editing in a side drawer. */
export function AssistantSkillPage() {
  const db = useAppDb();
  const search = Route.useSearch();
  const { page = 1, q = "", sortBy, sortDirection } = search;
  const view = search.view === "table" ? "table" : "cards";
  usePersistedListTablePrefs(db, "assistant-skills", search);
  const [editing, setEditing] = useState<SkillDraft | null>(null);

  useEffect(() => {
    ensureBuiltinAssistantSkills(db);
  }, [db]);

  const list = useSkillPage({ q, page, sortBy, sortDirection });
  // The drawer reads its skill on its own, so it stays open across pages and searches.
  const editingId = editing?.kind === "edit" ? editing.id : "";
  const { data: editingRows } = useLiveQuery(
    (query) =>
      query
        .from({ skill: db.collections.assistantSkill })
        .where(({ skill }) => eq(skill.id, editingId)),
    [editingId],
  );
  const selected = editingRows?.[0] ?? null;
  const openSkill = (id: string) => setEditing({ kind: "edit", id });

  let editor: ReactNode = null;
  if (editing?.kind === "new") {
    editor = (
      <AssistantSkillEditor
        key="new"
        skill={null}
        layout="drawer"
        onClose={() => setEditing(null)}
      />
    );
  } else if (selected) {
    editor = (
      <AssistantSkillEditor
        key={selected.id}
        skill={selected}
        layout="drawer"
        onClose={() => setEditing(null)}
      />
    );
  }

  const actions = (
    <Button
      variant="outline"
      size="sm"
      onClick={() => setEditing({ kind: "new" })}
      data-test="assistant-skill-create"
    >
      <Plus className="mr-1 size-4" /> New skill
    </Button>
  );

  const filters = (
    <>
      <EventSourcedSortToolbar
        collection={db.collections.assistantSkill}
        sortableColumns={createSortableColumns(db.collections.assistantSkill, [
          { value: "name", label: "Name" },
          { value: "updatedAt", label: "Updated" },
          { value: "createdAt", label: "Created" },
        ])}
        defaultSortBy={SKILL_DEFAULT_SORT.sortBy}
        defaultSortDirection={SKILL_DEFAULT_SORT.direction}
      />
      <EntityViewToggle dataTest="assistant-skills-view-toggle" />
    </>
  );

  let body: ReactNode;
  if (list.isLoading) {
    body = <RouterPendingComponent />;
  } else if (list.skills.length === 0) {
    body = (
      <LibraryEmpty
        icon={CatIcon}
        title="No assistant skills yet"
        description="Write instructions the assistants should follow, like your tone or how to phrase results."
        actionLabel="New skill"
        onAction={() => setEditing({ kind: "new" })}
        hasSearch={list.hasSearch}
        dataTest="assistant-skills-empty"
      />
    );
  } else if (view === "cards") {
    body = <SkillCards skills={list.skills} onOpen={openSkill} />;
  } else {
    body = <SkillTable skills={list.skills} onOpen={openSkill} />;
  }

  return (
    <EventSourcedListScaffold
      routeID={ROUTE_ID}
      title={TITLE}
      description={DESCRIPTION}
      searchPlaceholder="Search skills…"
      totalPages={list.isLoading ? 0 : list.totalPages}
      actions={actions}
      filters={filters}
      dataTest="assistant-skills-page"
    >
      {body}
      <Sheet
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        <SheetContent
          side="right"
          className="w-full gap-0 sm:max-w-xl"
          data-test="assistant-skill-drawer"
        >
          <SheetHeader className="border-b pr-10">
            <SheetTitle>{selected?.name ?? "New skill"}</SheetTitle>
            <SheetDescription>
              Opens here for a quick edit. Use the full page when the file is long.
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{editor}</div>
        </SheetContent>
      </Sheet>
    </EventSourcedListScaffold>
  );
}
