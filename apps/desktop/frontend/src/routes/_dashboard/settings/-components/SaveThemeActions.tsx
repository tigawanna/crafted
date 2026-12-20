import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getCustomTheme, saveCustomTheme, updateCustomTheme } from "@/lib/appearance/custom-themes";
import {
  applyCustomTheme,
  cancelColorEdits,
  commitColorEdits,
  hasColorEdits,
  useAppearance,
} from "@/lib/appearance/store";
import { Check, Plus, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ResetAppearanceButton } from "./ResetAppearanceButton";
import { useCurrentColors } from "./use-current-colors";

/** Save and Cancel wake up only once a colour has changed; Cancel puts back what was there. */
export function SaveThemeActions() {
  const appearance = useAppearance();
  const current = useCurrentColors();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const active = getCustomTheme({ id: appearance.activeThemeId });
  const changed = hasColorEdits({ value: appearance });

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const created = saveCustomTheme({ input: { ...current, name } });
    if (created === null) return;
    applyCustomTheme({ theme: created });
    setName("");
    setCreating(false);
  }

  function handleUpdate() {
    if (!active) return;
    updateCustomTheme({ id: active.id, input: { ...current, name: active.name } });
    commitColorEdits();
  }

  function handleCancel() {
    cancelColorEdits();
    setName("");
    setCreating(false);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {active ? (
          <Button size="sm" disabled={!changed} onClick={handleUpdate}>
            {changed ? <Check className="size-3.5" aria-hidden /> : null}
            {changed ? `Save changes to “${active.name}”` : `“${active.name}” saved`}
          </Button>
        ) : null}
        <Button
          variant="outline"
          size="sm"
          disabled={!changed || creating}
          onClick={() => setCreating(true)}
        >
          <Plus className="size-3.5" aria-hidden />
          Save as a new theme
        </Button>
        <Button variant="ghost" size="sm" disabled={!changed} onClick={handleCancel}>
          <X className="size-3.5" aria-hidden />
          Cancel
        </Button>
        <span className="ml-auto">
          <ResetAppearanceButton />
        </span>
      </div>
      {changed && active ? (
        <p className="text-xs text-warning" role="status">
          Unsaved changes to “{active.name}”. Switching themes discards them.
        </p>
      ) : null}
      {creating ? (
        <form className="flex flex-wrap items-center gap-2" onSubmit={handleSave}>
          <Input
            className="h-8 flex-1"
            placeholder="Name your theme, e.g. Forest"
            aria-label="Theme name"
            maxLength={40}
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setCreating(false);
            }}
          />
          <Button type="submit" size="sm" disabled={!name.trim()}>
            Save theme
          </Button>
        </form>
      ) : null}
    </div>
  );
}
