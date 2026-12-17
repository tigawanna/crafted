/** The Settings page's client tools; each needs the provider part it reads. */
import {
  editCustomThemeToolDefinition,
  getAppStatusToolDefinition,
  runMaintenanceToolDefinition,
  setAppearanceToolDefinition,
} from "@repo/isomorphic/agentic/definitions/settings-definitions";
import { getAppStatus } from "./app-status.ts";
import { editCustomTheme, setAppearance } from "./appearance-tools.ts";
import { getAppSettingsProvider, type AppearanceHost } from "./provider.ts";

function appearanceHost(): AppearanceHost {
  const host = getAppSettingsProvider()?.appearance;
  if (!host) throw new Error("Appearance settings are only in the desktop app.");
  return host;
}

export const getAppStatusClientTool = getAppStatusToolDefinition.client((input) =>
  getAppStatus({ provider: getAppSettingsProvider(), input }),
);

export const setAppearanceClientTool = setAppearanceToolDefinition.client((input) =>
  setAppearance({ host: appearanceHost(), input }),
);

export const editCustomThemeClientTool = editCustomThemeToolDefinition.client((input) =>
  editCustomTheme({ host: appearanceHost(), input }),
);

export const runMaintenanceClientTool = runMaintenanceToolDefinition.client((input) => {
  const run = getAppSettingsProvider()?.maintenance;
  if (!run) throw new Error("Maintenance actions are only in the desktop app.");
  return run(input);
});

export const settingsClientTools = [
  getAppStatusClientTool,
  setAppearanceClientTool,
  editCustomThemeClientTool,
  runMaintenanceClientTool,
];
