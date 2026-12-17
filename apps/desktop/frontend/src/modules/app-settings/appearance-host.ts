/* The assistant's view of the appearance store (lib/appearance): the same
   functions the Settings → Appearance cards call, so a change from the chat
   paints and persists exactly like a click. */
import type { AppearanceHost } from "@repo/ai-chat/tools/app-settings/provider";
import {
  deleteCustomTheme,
  getCustomTheme,
  getCustomThemes,
  saveCustomTheme,
  updateCustomTheme,
} from "@/lib/appearance/custom-themes";
import {
  applyCustomTheme,
  getAppearance,
  setTextScale,
  setThemeMode,
  setUiScale,
} from "@/lib/appearance/store";

export const appearanceHost: AppearanceHost = {
  get() {
    const state = getAppearance();
    const theme = state.mode === "custom" ? getCustomTheme({ id: state.activeThemeId }) : undefined;
    return {
      mode: state.mode,
      themeId: theme?.id ?? null,
      themeName: theme?.name ?? null,
      uiScale: state.uiScale,
      textScale: state.textScale,
    };
  },
  set({ mode, themeId, uiScale, textScale }) {
    if (mode) setThemeMode({ mode });
    if (themeId) {
      const theme = getCustomTheme({ id: themeId });
      if (theme) applyCustomTheme({ theme });
    }
    if (uiScale !== undefined) setUiScale({ value: uiScale });
    if (textScale !== undefined) setTextScale({ value: textScale });
  },
  themes: () => [...getCustomThemes()],
  create: (input) => saveCustomTheme({ input }),
  update({ id, theme }) {
    updateCustomTheme({ id, input: theme });
    const saved = getCustomTheme({ id }) ?? null;
    // Re-wear an updated theme that is on screen, so the new colours show.
    if (saved && getAppearance().activeThemeId === id) applyCustomTheme({ theme: saved });
    return saved;
  },
  remove({ id }) {
    const theme = getCustomTheme({ id });
    if (!theme) return null;
    if (getAppearance().activeThemeId === id) setThemeMode({ mode: "system" });
    deleteCustomTheme({ id });
    return theme;
  },
};
