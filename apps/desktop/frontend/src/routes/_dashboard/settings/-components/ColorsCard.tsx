import { Button } from "@/components/ui/button";
import type { ColorKey } from "@/lib/appearance/constants";
import { setColor, useAppearance } from "@/lib/appearance/store";
import { Palette } from "lucide-react";
import { SaveThemeActions } from "./SaveThemeActions";
import { SavedThemesList } from "./SavedThemesList";
import { SettingsCard } from "./SettingsCard";
import { useCurrentColors } from "./use-current-colors";

/** The rainbow, so no two quick picks look alike. */
const PRIMARY_PRESETS = [
  { name: "Red", color: "#dc2626" },
  { name: "Orange", color: "#ea580c" },
  { name: "Yellow", color: "#eab308" },
  { name: "Green", color: "#16a34a" },
  { name: "Blue", color: "#2563eb" },
  { name: "Indigo", color: "#4338ca" },
  { name: "Violet", color: "#9333ea" },
];

const FIELDS: ReadonlyArray<{ key: ColorKey; label: string }> = [
  { key: "accent", label: "Accent" },
  { key: "primary", label: "Primary" },
  { key: "background", label: "Background" },
  { key: "text", label: "Text" },
];

export function ColorsCard() {
  const appearance = useAppearance();
  const current = useCurrentColors();

  return (
    <SettingsCard
      id="settings-custom-themes"
      title="Colors"
      description="Accent tints badges and highlights. Primary fills action buttons and picks readable text automatically. Background and text reshape the rest of the palette."
    >
      <div className="flex flex-wrap gap-2" role="group" aria-label="Primary color presets">
        {PRIMARY_PRESETS.map((preset) => {
          const selected = appearance.primary === preset.color;
          return (
            <Button
              key={preset.color}
              variant="ghost"
              size="icon-xs"
              title={preset.name}
              aria-label={`${preset.name} primary`}
              aria-pressed={selected}
              style={{ backgroundColor: preset.color }}
              className={`size-7 rounded-full ring-offset-2 ring-offset-base-100 ${selected ? "ring-2 ring-base-content" : ""}`}
              onClick={() => setColor({ key: "primary", color: preset.color })}
            />
          );
        })}
        <Button
          title="Use the theme's default primary"
          aria-pressed={appearance.primary === null}
          variant="outline"
          size="icon-xs"
          className="size-7 rounded-full"
          onClick={() => setColor({ key: "primary", color: null })}
        >
          <Palette className="size-3.5" aria-hidden />
        </Button>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        {FIELDS.map(({ key, label }) => (
          <div key={key} className="flex items-center gap-2 rounded-lg border border-border p-2">
            <label className="flex flex-1 items-center gap-2 text-sm">
              <input
                type="color"
                className="size-8 cursor-pointer rounded border-0 bg-transparent"
                value={current[key]}
                aria-label={`Custom ${label.toLowerCase()} color`}
                onChange={(event) => setColor({ key, color: event.target.value })}
              />
              <span className="font-medium">{label}</span>
              <code className="text-xs text-base-content/60">{current[key].toUpperCase()}</code>
            </label>
            <Button
              variant="ghost"
              size="xs"
              disabled={appearance[key] === null}
              onClick={() => setColor({ key, color: null })}
            >
              Theme default
            </Button>
          </div>
        ))}
      </div>

      <SaveThemeActions />
      <SavedThemesList />
    </SettingsCard>
  );
}
