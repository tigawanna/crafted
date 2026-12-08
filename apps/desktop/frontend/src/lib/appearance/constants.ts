/** The base palette painted on screen, after resolving "system"/"custom". */
export type Theme = "light" | "dark" | "black";
/** A user-facing choice. "system" follows the OS; "custom" wears a saved theme. */
export type ThemeMode = Theme | "system" | "custom";

/** A saved, named appearance preset. */
export interface CustomTheme {
  id: string;
  name: string;
  background: string;
  accent: string;
  primary: string;
  text: string;
}

export type ThemeColors = Pick<CustomTheme, "accent" | "primary" | "background" | "text">;

export interface AppearanceState extends Record<keyof ThemeColors, string | null> {
  mode: ThemeMode;
  activeThemeId: string | null;
  systemDark: boolean;
  /** Scales the whole UI via the root font size. */
  uiScale: number;
  /** Scales Tailwind text sizes only. */
  textScale: number;
}

export const THEME_MODES: readonly ThemeMode[] = ["light", "dark", "black", "system", "custom"];
export const THEME_LABELS: Record<Theme, string> = {
  light: "Light",
  dark: "Dark",
  black: "Pitch black",
};

/** Mirrors packages/ui/src/styles/daisy-theme.css so the pickers show real values. */
export const THEME_DEFAULTS: Record<Theme, ThemeColors> = {
  light: { background: "#fbfbf9", text: "#1b1d1a", primary: "#267d42", accent: "#ffedd5" },
  dark: { background: "#121613", text: "#e8ede9", primary: "#56bc7d", accent: "#b5332e" },
  black: { background: "#000000", text: "#fafafa", primary: "#56bc7d", accent: "#b5332e" },
};

export const SCALE_MIN = 0.8;
export const SCALE_MAX = 1.5;
export const SCALE_STEP = 0.05;
export const DEFAULT_SCALE = 1;

export const STORAGE_KEYS = {
  mode: "cravfted-desktop-appearance-mode",
  activeThemeId: "cravfted-desktop-active-theme",
  uiScale: "cravfted-desktop-ui-scale",
  textScale: "cravfted-desktop-text-scale",
  accent: "cravfted-desktop-accent",
  primary: "cravfted-desktop-primary",
  background: "cravfted-desktop-background",
  text: "cravfted-desktop-text",
  customThemes: "cravfted-desktop-custom-themes",
} as const;

export const COLOR_KEYS = ["accent", "primary", "background", "text"] as const;
export type ColorKey = (typeof COLOR_KEYS)[number];
