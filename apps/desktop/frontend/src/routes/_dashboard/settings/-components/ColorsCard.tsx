import { Button } from "@/components/ui/button";
import type { ColorKey } from "@/lib/appearance/constants";
import { setColor, useAppearance } from "@/lib/appearance/store";
import { Palette } from "lucide-react";
import { SaveThemeActions } from "./SaveThemeActions";
import { SavedThemesList } from "./SavedThemesList";
import { SettingsCard } from "./SettingsCard";
import { useCurrentColors } from "./use-current-colors";

const ACCENT_PRESETS = [
  { name: "Terracotta", color: "#b65e37" },
  { name: "Indigo", color: "#6366f1" },
  { name: "Violet", color: "#8b5cf6" },
  { name: "Teal", color: "#0d9488" },
  { name: "Blue", color: "#2563eb" },
  { name: "Lime", color: "#65a30d" },
  { name: "Rose", color: "#e11d48" },
  { name: "Amber", color: "#d97706" },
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
      eyebrow="Identity"
      title="Colors"
      description="Accent tints badges and highlights. Primary fills action buttons and picks readable text automatically. Background and text reshape the rest of the palette."
    >
      <div className="flex flex-wrap gap-2" role="group" aria-label="Accent color presets">
        {ACCENT_PRESETS.map((preset) => {
          const selected = appearance.accent === preset.color;
          return (
            <Button
              key={preset.color}
              variant="ghost"
              size="icon-xs"
              title={preset.name}
              aria-label={`${preset.name} accent`}
              aria-pressed={selected}
              style={{ backgroundColor: preset.color }}
              className={`size-7 rounded-full ring-offset-2 ring-offset-base-100 ${selected ? "ring-2 ring-base-content" : ""}`}
              onClick={() => setColor({ key: "accent", color: preset.color })}
            />
          );
        })}
        <Button
          title="Use the theme's default accent"
          aria-pressed={appearance.accent === null}
          variant="outline"
          size="icon-xs"
          className="size-7 rounded-full"
          onClick={() => setColor({ key: "accent", color: null })}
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
