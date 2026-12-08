import { resolveTheme } from "@/lib/appearance/apply";
import { THEME_DEFAULTS, type ThemeColors } from "@/lib/appearance/constants";
import { useAppearance } from "@/lib/appearance/store";

/** The colours on screen right now: stored overrides, else the theme defaults. */
export function useCurrentColors(): ThemeColors {
  const appearance = useAppearance();
  const defaults = THEME_DEFAULTS[resolveTheme({ state: appearance })];
  return {
    accent: appearance.accent ?? defaults.accent,
    primary: appearance.primary ?? defaults.primary,
    background: appearance.background ?? defaults.background,
    text: appearance.text ?? defaults.text,
  };
}
