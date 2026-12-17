import type { AppStatusReport } from "@repo/isomorphic/agentic/tool-schemas/settings/index";
import type { AppearanceHost } from "../provider.ts";

const MODE_LABEL = {
  light: "Light",
  dark: "Dark",
  black: "Pitch black",
  system: "System (follows the device)",
  custom: "Custom",
} as const;

export function appearanceReport({ host }: { host: AppearanceHost }): AppStatusReport {
  const current = host.get();
  const themes = host.themes();
  const theme =
    current.mode === "custom" && current.themeName
      ? `Custom theme “${current.themeName}”`
      : MODE_LABEL[current.mode];
  return {
    area: "appearance",
    summary: [
      `Theme: ${theme}.`,
      `Interface size ${Math.round(current.uiScale * 100)}%, text size ${Math.round(current.textScale * 100)}%.`,
      themes.length === 0
        ? "No saved custom themes."
        : `${themes.length} saved custom theme${themes.length === 1 ? "" : "s"}.`,
    ],
    issues: [],
    facts: { ...current },
    options: themes.map((saved) => ({
      id: saved.id,
      label: saved.name,
      detail: `background ${saved.background}, text ${saved.text}, primary ${saved.primary}, accent ${saved.accent}`,
    })),
  };
}
