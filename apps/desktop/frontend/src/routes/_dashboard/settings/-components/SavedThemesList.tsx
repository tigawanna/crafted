import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CustomTheme } from "@/lib/appearance/constants";
import {
  deleteCustomTheme,
  updateCustomTheme,
  useCustomThemes,
} from "@/lib/appearance/custom-themes";
import { applyCustomTheme, setThemeMode, useAppearance } from "@/lib/appearance/store";
import { Check, Pencil, Trash2, X } from "lucide-react";
import { useState } from "react";

export function SavedThemesList() {
  const appearance = useAppearance();
  const themes = useCustomThemes();
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  function commitRename({ theme }: { theme: CustomTheme }) {
    const name = draft.trim();
    if (name && name !== theme.name) updateCustomTheme({ id: theme.id, input: { ...theme, name } });
    setRenamingId(null);
  }

  function handleDelete({ id }: { id: string }) {
    deleteCustomTheme({ id });
    if (appearance.activeThemeId === id) setThemeMode({ mode: "system" });
  }

  return (
    <div className="flex flex-col gap-2 border-t border-border pt-4">
      <h3 className="text-sm font-semibold">Saved themes</h3>
      {themes.length === 0 ? (
        <p className="text-xs text-base-content/60">
          No saved themes yet. Pick your colours, then choose “Save as a new theme”.
        </p>
      ) : null}
      {themes.map((theme) => {
        const active = theme.id === appearance.activeThemeId;
        const renaming = renamingId === theme.id;
        return (
          <div
            key={theme.id}
            className={`flex items-center gap-2 rounded-lg border p-2 ${active ? "border-primary" : "border-border"}`}
          >
            {renaming ? (
              <Input
                autoFocus
                className="h-8 flex-1"
                aria-label={`Rename ${theme.name}`}
                maxLength={40}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") commitRename({ theme });
                  if (event.key === "Escape") setRenamingId(null);
                }}
              />
            ) : (
              <Button
                variant="ghost"
                className="h-auto flex-1 justify-start gap-3 px-1 py-1 text-left"
                aria-pressed={active}
                onClick={() => applyCustomTheme({ theme })}
              >
                <span
                  aria-hidden
                  className="size-6 rounded-full border border-border"
                  style={{
                    background: `linear-gradient(135deg, ${theme.background} 50%, ${theme.accent} 50%)`,
                  }}
                />
                <span className="flex flex-col">
                  <strong className="text-sm">{theme.name}</strong>
                  <small className="text-xs text-base-content/60">
                    {theme.background.toUpperCase()} · {theme.accent.toUpperCase()}
                  </small>
                </span>
                {active ? <Check className="ml-auto size-4 text-primary" aria-hidden /> : null}
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={renaming ? "Save name" : `Rename ${theme.name}`}
              onClick={() => {
                if (renaming) return commitRename({ theme });
                setDraft(theme.name);
                setRenamingId(theme.id);
              }}
            >
              {renaming ? (
                <Check className="size-3.5" aria-hidden />
              ) : (
                <Pencil className="size-3.5" aria-hidden />
              )}
            </Button>
            {renaming ? (
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Cancel rename"
                onClick={() => setRenamingId(null)}
              >
                <X className="size-3.5" aria-hidden />
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="icon-xs"
                className="text-error"
                aria-label={`Delete ${theme.name}`}
                onClick={() => handleDelete({ id: theme.id })}
              >
                <Trash2 className="size-3.5" aria-hidden />
              </Button>
            )}
          </div>
        );
      })}
    </div>
  );
}
