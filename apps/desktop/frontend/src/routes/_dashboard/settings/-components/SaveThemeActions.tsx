import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { themesDiffer } from "@/lib/appearance/color";
import { getCustomTheme, saveCustomTheme, updateCustomTheme } from "@/lib/appearance/custom-themes";
import { applyCustomTheme, useAppearance } from "@/lib/appearance/store";
import { Check, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useCurrentColors } from "./use-current-colors";

export function SaveThemeActions() {
  const appearance = useAppearance();
  const current = useCurrentColors();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const active = getCustomTheme({ id: appearance.activeThemeId });
  const dirty =
    active !== undefined &&
    themesDiffer({
      a: { ...current },
      b: {
        accent: active.accent,
        primary: active.primary,
        background: active.background,
        text: active.text,
      },
    });

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const created = saveCustomTheme({ input: { ...current, name } });
    if (created === null) return;
    applyCustomTheme({ theme: created });
    setName("");
    setCreating(false);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {active ? (
          <Button
            size="sm"
            disabled={!dirty}
            onClick={() =>
              updateCustomTheme({ id: active.id, input: { ...current, name: active.name } })
            }
          >
            {dirty ? <Check className="size-3.5" aria-hidden /> : null}
            {dirty ? `Save changes to “${active.name}”` : `“${active.name}” saved`}
          </Button>
        ) : null}
        <Button variant="outline" size="sm" onClick={() => setCreating(true)}>
          <Plus className="size-3.5" aria-hidden />
          Save as a new theme
        </Button>
      </div>
      {dirty && active ? (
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
          />
          <Button type="submit" size="sm" disabled={!name.trim()}>
            Save theme
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setCreating(false)}>
            Cancel
          </Button>
        </form>
      ) : null}
    </div>
  );
}
