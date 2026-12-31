import { Button } from "../ui/button";
import { Switch } from "../ui/switch";
import { Textarea } from "../ui/textarea";
import { useAppDb, useAppDbUserId } from "@repo/app-db/react";
import {
  composeSkillMarkdown,
  skillDocument,
} from "@repo/app-db/rows/assistant-skills/assistant-skill-markdown";
import {
  ASSISTANT_SKILL_BODY_MAX,
  deleteAssistantSkill,
  insertAssistantSkill,
  resetBuiltinAssistantSkill,
  updateAssistantSkill,
} from "@repo/app-db/rows/assistant-skills/assistant-skill-rows";
import type { AssistantSkill, AssistantSkillScope } from "@repo/app-db/schemas";
import { cn } from "../lib/utils";
import { ChangedElsewhere } from "../resume/resume-editor-forms/synced-draft/ChangedElsewhere";
import { useSyncedDraft } from "../resume/resume-editor-forms/synced-draft/use-synced-draft";
import { unwrapUnknownError } from "@repo/utils/errors";
import { useNavigate } from "@tanstack/react-router";
import { Maximize2 } from "lucide-react";
import { toast } from "sonner";

const SCOPE_OPTIONS: { id: AssistantSkillScope; label: string }[] = [
  { id: "resume", label: "Résumé chat" },
  { id: "experience", label: "Experience chat" },
  { id: "dashboard", label: "Dashboard chat" },
];

const EMPTY_DOCUMENT = composeSkillMarkdown({ name: "", description: "", body: "" });

type SkillDraft = { document: string; scopes: AssistantSkillScope[]; isDefault: boolean };

const FIELD_LABELS: Record<keyof SkillDraft, string> = {
  document: "The skill file",
  scopes: "The chats",
  isDefault: "Default skill",
};

export function AssistantSkillEditor({
  skill,
  layout,
  onClose,
}: {
  /** Null starts a new skill. */
  skill: AssistantSkill | null;
  /** Drawer is the short view. Page is for a long skill file. */
  layout: "drawer" | "page";
  onClose: () => void;
}) {
  const db = useAppDb();
  const viewerId = useAppDbUserId();
  const navigate = useNavigate();
  // An agent may edit the skill while it is open here; Save must not put the old text back.
  const { draft, patch, reset, conflicts } = useSyncedDraft<SkillDraft>({
    saved: {
      document: skill ? skillDocument(skill) : EMPTY_DOCUMENT,
      scopes: skill?.scopes ?? ["resume"],
      isDefault: skill?.isDefault ?? false,
    },
  });
  const { document, scopes, isDefault } = draft;

  function toggleScope(scope: AssistantSkillScope) {
    patch({
      scopes: scopes.includes(scope) ? scopes.filter((item) => item !== scope) : [...scopes, scope],
    });
  }

  function persist() {
    if (scopes.length === 0) {
      toast.error("Pick at least one chat");
      return null;
    }
    const values = { name: skill?.name ?? "", body: document, scopes, isDefault };
    try {
      if (skill) {
        updateAssistantSkill(db, skill.id, values);
        return skill.id;
      }
      return insertAssistantSkill(db, viewerId ?? undefined, values).id;
    } catch (error: unknown) {
      toast.error("Could not save the skill", { description: unwrapUnknownError(error).message });
      return null;
    }
  }

  function save() {
    const id = persist();
    if (!id) return;
    toast.success(skill ? "Skill saved" : "Skill added");
    onClose();
  }

  function openFullPage() {
    const id = persist();
    if (!id) return;
    void navigate({ to: "/assistant-skills/$skillId", params: { skillId: id } });
  }

  function remove() {
    if (!skill || skill.builtinKey) return;
    deleteAssistantSkill(db, skill.id);
    toast.success("Skill removed");
    onClose();
  }

  return (
    <form
      className="flex flex-col gap-4"
      data-test="assistant-skill-editor"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium">Load by default in</legend>
        <div className="flex flex-wrap gap-2">
          {SCOPE_OPTIONS.map((scope) => {
            const selected = scopes.includes(scope.id);
            return (
              <button
                key={scope.id}
                type="button"
                aria-pressed={selected}
                onClick={() => toggleScope(scope.id)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs",
                  selected
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-base-content/15 text-base-content/70",
                )}
                data-test={`assistant-skill-scope-${scope.id}`}
              >
                {scope.label}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium">Default skill</p>
          <p className="text-xs text-muted-foreground">
            Loaded on every chat you checked above. You can still attach it by hand.
          </p>
        </div>
        <Switch
          checked={isDefault}
          onCheckedChange={(next) => patch({ isDefault: next })}
          aria-label="Default skill"
          data-test="assistant-skill-default"
        />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-1.5">
        <label htmlFor="assistant-skill-body" className="text-sm font-medium">
          Skill file
        </label>
        <p className="text-xs text-muted-foreground">
          Markdown. The name and description stay in the front matter between the --- lines.
        </p>
        <Textarea
          id="assistant-skill-body"
          value={document}
          onChange={(event) =>
            patch({ document: event.target.value.slice(0, ASSISTANT_SKILL_BODY_MAX) })
          }
          rows={layout === "page" ? 28 : 16}
          className={cn(
            "resize-y font-mono text-sm leading-6",
            layout === "page" ? "min-h-[70vh]" : "min-h-72",
          )}
          spellCheck={false}
          data-test="assistant-skill-body"
        />
        <p className="text-xs text-muted-foreground">
          {document.length.toLocaleString()} / {ASSISTANT_SKILL_BODY_MAX.toLocaleString()}
        </p>
      </div>
      <ChangedElsewhere fields={conflicts.map((field) => FIELD_LABELS[field])} onUseSaved={reset} />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" data-test="assistant-skill-save">
          Save
        </Button>
        {layout === "drawer" ? (
          <Button
            type="button"
            variant="outline"
            onClick={openFullPage}
            data-test="assistant-skill-open-page"
          >
            <Maximize2 className="size-4" />
            Open full page
          </Button>
        ) : null}
        <Button type="button" variant="ghost" onClick={onClose}>
          {layout === "page" ? "Back" : "Cancel"}
        </Button>
        {skill?.builtinKey ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              resetBuiltinAssistantSkill(db, skill.id);
              toast.success("Restored the shipped instructions");
              onClose();
            }}
            data-test="assistant-skill-reset"
          >
            Restore shipped text
          </Button>
        ) : null}
        {skill && !skill.builtinKey ? (
          <Button
            type="button"
            variant="ghost"
            className="text-destructive ml-auto"
            onClick={remove}
            data-test="assistant-skill-delete"
          >
            Delete
          </Button>
        ) : null}
      </div>
    </form>
  );
}
