import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getCustomTheme, useCustomThemes } from "@/lib/appearance/custom-themes";
import { applyCustomTheme, useAppearance } from "@/lib/appearance/store";
import { Palette } from "lucide-react";
import { optionClass } from "./option-class";

/** The custom slot beside the built-in themes: shows the active custom theme and lists the rest. */
export function CustomThemeOption() {
  const appearance = useAppearance();
  const themes = useCustomThemes();
  const selected = appearance.mode === "custom";
  const active = getCustomTheme({ id: appearance.activeThemeId });

  function openBuilder() {
    document.getElementById("settings-custom-themes")?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <div className={`${optionClass({ selected })} col-span-full flex-row items-center gap-3`}>
      <span
        aria-hidden
        className="size-8 shrink-0 rounded-full border border-border"
        style={
          active
            ? {
                background: `linear-gradient(135deg, ${active.background} 50%, ${active.accent} 50%)`,
              }
            : undefined
        }
      >
        {active ? null : <Palette className="m-2 size-4" />}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <strong className="truncate text-sm">{selected && active ? active.name : "Custom"}</strong>
        <small className="text-xs text-base-content/60">
          {themes.length === 0 ? "No saved themes yet" : `${themes.length} saved`}
        </small>
      </div>
      {themes.length > 0 ? (
        <Select
          value={selected && active ? active.id : ""}
          onValueChange={(id) => {
            const theme = getCustomTheme({ id });
            if (theme) applyCustomTheme({ theme });
          }}
        >
          <SelectTrigger
            size="sm"
            className="w-44"
            aria-label="Choose a custom theme"
            data-test="desktop-custom-theme-select"
          >
            <SelectValue placeholder="Pick a theme…" />
          </SelectTrigger>
          <SelectContent>
            {themes.map((theme) => (
              <SelectItem key={theme.id} value={theme.id}>
                {theme.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <Button variant="ghost" size="sm" onClick={openBuilder}>
          Build one
        </Button>
      )}
    </div>
  );
}
