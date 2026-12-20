import { useSyncExternalStore } from "react";
import { applyAppearance } from "./apply";
import { normalizeColor } from "./color";
import {
  COLOR_KEYS,
  DEFAULT_SCALE,
  SCALE_MAX,
  SCALE_MIN,
  STORAGE_KEYS,
  THEME_MODES,
  type AppearanceState,
  type ColorKey,
  type CustomTheme,
  type ThemeMode,
} from "./constants";
import { readStorage, writeStorage } from "./storage";

export function clampScale({ value }: { value: number }): number {
  if (!Number.isFinite(value)) return DEFAULT_SCALE;
  return Math.round(Math.min(SCALE_MAX, Math.max(SCALE_MIN, value)) * 100) / 100;
}

function parseMode({ raw }: { raw: string | null }): ThemeMode {
  return THEME_MODES.find((mode) => mode === raw) ?? "system";
}

function parseScale({ raw }: { raw: string | null }): number {
  return raw === null ? DEFAULT_SCALE : clampScale({ value: Number(raw) });
}

function prefersDark(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

const DEFAULT_STATE: AppearanceState = {
  mode: "system",
  activeThemeId: null,
  systemDark: false,
  uiScale: DEFAULT_SCALE,
  textScale: DEFAULT_SCALE,
  accent: null,
  primary: null,
  background: null,
  text: null,
};

function readState(): AppearanceState {
  const color = (key: ColorKey) => normalizeColor({ raw: readStorage({ key: STORAGE_KEYS[key] }) });
  return {
    mode: parseMode({ raw: readStorage({ key: STORAGE_KEYS.mode }) }),
    activeThemeId: readStorage({ key: STORAGE_KEYS.activeThemeId }),
    systemDark: prefersDark(),
    uiScale: parseScale({ raw: readStorage({ key: STORAGE_KEYS.uiScale }) }),
    textScale: parseScale({ raw: readStorage({ key: STORAGE_KEYS.textScale }) }),
    accent: color("accent"),
    primary: color("primary"),
    background: color("background"),
    text: color("text"),
  };
}

let state: AppearanceState = typeof window === "undefined" ? DEFAULT_STATE : readState();
const listeners = new Set<() => void>();
applyAppearance({ state });

type ColorOverrides = Pick<AppearanceState, ColorKey>;

function pickColors({ value }: { value: AppearanceState }): ColorOverrides {
  return {
    accent: value.accent,
    primary: value.primary,
    background: value.background,
    text: value.text,
  };
}

/** The colours the user started from: what Cancel goes back to. It moves whenever colours
    are settled (a theme applied or saved, a mode picked, a reset), not on each tweak. */
let colorBaseline: ColorOverrides = pickColors({ value: state });

function rebaseline(): void {
  colorBaseline = pickColors({ value: state });
}

function publish({ next }: { next: Partial<AppearanceState> }): void {
  state = { ...state, ...next };
  applyAppearance({ state });
  for (const listener of listeners) listener();
}

function persist({ next }: { next: Partial<AppearanceState> }): void {
  for (const key of PERSISTED_KEYS) {
    if (!(key in next)) continue;
    const value = next[key];
    writeStorage({ key: STORAGE_KEYS[key], value: value == null ? null : String(value) });
  }
  publish({ next });
}

const PERSISTED_KEYS = ["mode", "activeThemeId", "uiScale", "textScale", ...COLOR_KEYS] as const;

const CLEARED_COLORS = {
  activeThemeId: null,
  accent: null,
  primary: null,
  background: null,
  text: null,
};

/** Leaving a custom theme drops its colours so the built-in mode paints in full. */
export function setThemeMode({ mode }: { mode: ThemeMode }): void {
  persist({ next: mode === "custom" ? { mode } : { ...CLEARED_COLORS, mode } });
  rebaseline();
}

export function applyCustomTheme({ theme }: { theme: CustomTheme }): void {
  persist({
    next: {
      mode: "custom",
      activeThemeId: theme.id,
      accent: normalizeColor({ raw: theme.accent }),
      primary: normalizeColor({ raw: theme.primary }),
      background: normalizeColor({ raw: theme.background }),
      text: normalizeColor({ raw: theme.text }),
    },
  });
  rebaseline();
}

export function setColor({ key, color }: { key: ColorKey; color: string | null }): void {
  persist({ next: { [key]: normalizeColor({ raw: color }) } });
}

export function setUiScale({ value }: { value: number }): void {
  persist({ next: { uiScale: clampScale({ value }) } });
}

export function setTextScale({ value }: { value: number }): void {
  persist({ next: { textScale: clampScale({ value }) } });
}

export function resetAppearance(): void {
  persist({ next: { ...DEFAULT_STATE, systemDark: prefersDark() } });
  rebaseline();
}

/** True once any colour differs from where the user started. */
export function hasColorEdits({ value }: { value: AppearanceState }): boolean {
  return COLOR_KEYS.some((key) => value[key] !== colorBaseline[key]);
}

/** Puts the colours back to where the user started. */
export function cancelColorEdits(): void {
  persist({ next: { ...colorBaseline } });
}

/** Accepts the current colours as the new starting point (after saving them). */
export function commitColorEdits(): void {
  rebaseline();
  publish({ next: {} });
}

export function isAtDefaults({ value }: { value: AppearanceState }): boolean {
  return (
    value.mode === "system" &&
    value.activeThemeId === null &&
    value.uiScale === DEFAULT_SCALE &&
    value.textScale === DEFAULT_SCALE &&
    COLOR_KEYS.every((key) => value[key] === null)
  );
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const query = window.matchMedia("(prefers-color-scheme: dark)");
  const onSystem = (event: MediaQueryListEvent) => publish({ next: { systemDark: event.matches } });
  query.addEventListener("change", onSystem);
  return () => {
    listeners.delete(listener);
    query.removeEventListener("change", onSystem);
  };
}

/** The current appearance outside React (the assistant's settings tools). */
export function getAppearance(): AppearanceState {
  return state;
}

export function useAppearance(): AppearanceState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => DEFAULT_STATE,
  );
}
