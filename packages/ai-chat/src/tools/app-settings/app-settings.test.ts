import { toolsForPack } from "@repo/isomorphic/agentic/page-assistant-packs";
import type { CustomThemeRecord } from "@repo/isomorphic/agentic/tool-schemas/settings/index";
import { afterEach, describe, expect, it } from "vitest";
import { getAppStatus } from "./app-status.ts";
import { editCustomTheme, setAppearance } from "./appearance-tools.ts";
import { hostToolsForPack } from "./host-tools.ts";
import { setAppSettingsProvider, type AppearanceHost } from "./provider.ts";

function memoryAppearance(): AppearanceHost {
  let themes: CustomThemeRecord[] = [];
  let snapshot = {
    mode: "system" as const,
    themeId: null as string | null,
    uiScale: 1,
    textScale: 1,
  };
  let mode: "light" | "dark" | "black" | "system" | "custom" = snapshot.mode;
  let next = 1;
  return {
    get: () => ({
      ...snapshot,
      mode,
      themeName: themes.find((theme) => theme.id === snapshot.themeId)?.name ?? null,
    }),
    set(input) {
      if (input.mode) {
        mode = input.mode;
        snapshot = { ...snapshot, themeId: null };
      }
      if (input.themeId) {
        mode = "custom";
        snapshot = { ...snapshot, themeId: input.themeId };
      }
      if (input.uiScale !== undefined) snapshot = { ...snapshot, uiScale: input.uiScale };
    },
    themes: () => themes,
    create(input) {
      const theme = { id: `t${next++}`, ...input };
      themes = [...themes, theme];
      return theme;
    },
    update({ id, theme }) {
      themes = themes.map((saved) => (saved.id === id ? { id, ...theme } : saved));
      return themes.find((saved) => saved.id === id) ?? null;
    },
    remove({ id }) {
      const theme = themes.find((saved) => saved.id === id) ?? null;
      themes = themes.filter((saved) => saved.id !== id);
      return theme;
    },
  };
}

afterEach(() => setAppSettingsProvider({ provider: undefined }));

describe("settings tools", () => {
  it("sends only the settings tools the host can run", () => {
    expect(hostToolsForPack({ pack: "settings" }).map((tool) => tool.name)).toEqual(["ask_user"]);
    setAppSettingsProvider({ provider: { appearance: memoryAppearance() } });
    expect(hostToolsForPack({ pack: "settings" }).map((tool) => tool.name)).toEqual([
      "get_app_status",
      "set_appearance",
      "edit_custom_theme",
      "ask_user",
    ]);
    expect(hostToolsForPack({ pack: "library" })).toEqual(toolsForPack("library"));
  });

  it("reports what it can, names what this host lacks, and survives a failing area", async () => {
    const status = await getAppStatus({
      provider: {
        appearance: memoryAppearance(),
        sync: () => Promise.reject(new Error("Go is asleep")),
      },
      input: { areas: ["sync", "appearance", "embeddings"] },
    });
    expect(status.reports.map((report) => report.area)).toEqual(["sync", "appearance"]);
    expect(status.issues).toEqual(["Could not read sync: Go is asleep"]);
    expect(status.unavailable).toEqual(["embeddings"]);
  });

  it("creates a theme, warns on poor contrast, applies it, and undoes cleanly", () => {
    const host = memoryAppearance();
    const created = editCustomTheme({
      host,
      input: {
        action: "create",
        name: "Forest",
        background: "#2f6f4f",
        text: "#3a7a5a",
        accent: "#ffffff",
      },
    });
    expect(created.applied).toBe(true);
    expect(created.theme.primary).toBe("#ffffff");
    expect(created.warnings[0]).toContain("Text on the background");
    expect(host.get()).toMatchObject({ mode: "custom", themeName: "Forest" });

    const fixed = editCustomTheme({
      host,
      input: { action: "update", id: created.theme.id, text: "#f4f7f5" },
    });
    expect(fixed.warnings).toEqual([]);
    expect(fixed.theme.background).toBe("#2f6f4f");

    const changed = setAppearance({ host, input: { mode: "dark", uiScale: 1.1 } });
    expect(changed.previous.mode).toBe("custom");
    expect(changed.current).toMatchObject({ mode: "dark", uiScale: 1.1 });

    const removed = editCustomTheme({ host, input: { action: "delete", id: created.theme.id } });
    expect(removed.theme.name).toBe("Forest");
    expect(() => editCustomTheme({ host, input: { action: "delete", id: "nope" } })).toThrow(
      /get_app_status/,
    );
  });
});
