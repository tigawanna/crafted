import { THEME_LABELS, type ThemeMode } from "@/lib/appearance/constants";
import { resolveTheme } from "@/lib/appearance/apply";
import { getCustomTheme } from "@/lib/appearance/custom-themes";
import { setThemeMode, useAppearance } from "@/lib/appearance/store";
import { Eclipse, Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { CustomThemeOption } from "./CustomThemeOption";
import { optionClass } from "./option-class";
import { SettingsCard } from "./SettingsCard";

const OPTIONS: ReadonlyArray<{ mode: ThemeMode; label: string; hint: string; icon: LucideIcon }> = [
  { mode: "light", label: "Light", hint: "Bright and crisp", icon: Sun },
  { mode: "dark", label: "Dark", hint: "Easy on the eyes", icon: Moon },
  { mode: "black", label: "Pitch black", hint: "True black, OLED friendly", icon: Eclipse },
  { mode: "system", label: "System", hint: "Follow your device", icon: Monitor },
];

export function ThemeModeCard() {
  const appearance = useAppearance();
  const resolved = resolveTheme({ state: appearance });
  let hint = `Using ${THEME_LABELS[resolved]} theme.`;
  if (appearance.mode === "custom") {
    hint = `Using your ${getCustomTheme({ id: appearance.activeThemeId })?.name ?? "custom"} theme.`;
  } else if (appearance.mode === "system") {
    hint = `System is currently ${THEME_LABELS[resolved]}.`;
  }

  return (
    <SettingsCard
      eyebrow="Appearance"
      title="Theme"
      description="System follows your device and updates live."
    >
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="sr-only">Theme</legend>
        {OPTIONS.map(({ mode, label, hint: optionHint, icon: Icon }) => {
          const selected = appearance.mode === mode;
          return (
            <label
              key={mode}
              data-test={`desktop-theme-${mode}`}
              className={optionClass({ selected })}
            >
              <input
                type="radio"
                name="theme-mode"
                className="sr-only"
                checked={selected}
                onChange={() => setThemeMode({ mode })}
              />
              <Icon className="size-4" aria-hidden />
              <strong className="text-sm">{label}</strong>
              <small className="text-xs text-base-content/70">{optionHint}</small>
            </label>
          );
        })}
        <CustomThemeOption />
      </fieldset>
      <p className="text-xs text-base-content/60" role="status">
        {hint}
      </p>
    </SettingsCard>
  );
}
