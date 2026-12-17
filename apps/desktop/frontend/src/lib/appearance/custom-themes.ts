import { useSyncExternalStore } from "react";
import { normalizeColor } from "./color";
import { STORAGE_KEYS, type CustomTheme, type ThemeColors } from "./constants";
import { readStorage, writeStorage } from "./storage";

export type CustomThemeInput = ThemeColors & { name: string };

function sanitize({ input }: { input: CustomThemeInput }): CustomThemeInput | null {
  const name = input.name.trim();
  const background = normalizeColor({ raw: input.background });
  const accent = normalizeColor({ raw: input.accent });
  const text = normalizeColor({ raw: input.text });
  if (!name || background === null || accent === null || text === null) return null;
  return {
    name,
    background,
    accent,
    text,
    primary: normalizeColor({ raw: input.primary }) ?? accent,
  };
}

function parseThemes({ raw }: { raw: string | null }): CustomTheme[] {
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((entry: unknown): CustomTheme[] => {
      if (typeof entry !== "object" || entry === null) return [];
      const record: Record<string, unknown> = Object.fromEntries(Object.entries(entry));
      const field = (key: string) => (typeof record[key] === "string" ? record[key] : "");
      if (typeof record.id !== "string") return [];
      const clean = sanitize({
        input: {
          name: field("name"),
          background: field("background"),
          accent: field("accent"),
          primary: field("primary"),
          text: field("text"),
        },
      });
      return clean ? [{ id: record.id, ...clean }] : [];
    });
  } catch {
    return [];
  }
}

let themes: CustomTheme[] =
  typeof window === "undefined"
    ? []
    : parseThemes({ raw: readStorage({ key: STORAGE_KEYS.customThemes }) });
const listeners = new Set<() => void>();

function publish({ next }: { next: CustomTheme[] }): void {
  themes = next;
  writeStorage({ key: STORAGE_KEYS.customThemes, value: JSON.stringify(themes) });
  for (const listener of listeners) listener();
}

export function saveCustomTheme({ input }: { input: CustomThemeInput }): CustomTheme | null {
  const clean = sanitize({ input });
  if (clean === null) return null;
  const theme: CustomTheme = { id: crypto.randomUUID(), ...clean };
  publish({ next: [...themes, theme] });
  return theme;
}

export function updateCustomTheme({ id, input }: { id: string; input: CustomThemeInput }): void {
  const clean = sanitize({ input });
  if (clean === null) return;
  publish({ next: themes.map((theme) => (theme.id === id ? { ...theme, ...clean } : theme)) });
}

export function deleteCustomTheme({ id }: { id: string }): void {
  publish({ next: themes.filter((theme) => theme.id !== id) });
}

/** Saved themes outside React (the assistant's settings tools). */
export function getCustomThemes(): readonly CustomTheme[] {
  return themes;
}

export function getCustomTheme({ id }: { id: string | null }): CustomTheme | undefined {
  return id === null ? undefined : themes.find((theme) => theme.id === id);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useCustomThemes(): readonly CustomTheme[] {
  return useSyncExternalStore(
    subscribe,
    () => themes,
    () => themes,
  );
}
