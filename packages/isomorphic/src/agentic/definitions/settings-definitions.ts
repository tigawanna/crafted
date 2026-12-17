/** Settings page tools: one status read, appearance, custom themes, and approved upkeep. */
import { toolDefinition } from "@tanstack/ai";
import {
  editCustomThemeToolInputSchema,
  editCustomThemeToolOutputSchema,
  getAppStatusToolInputSchema,
  getAppStatusToolOutputSchema,
  runMaintenanceToolInputSchema,
  runMaintenanceToolOutputSchema,
  setAppearanceToolInputSchema,
  setAppearanceToolOutputSchema,
} from "../tool-schemas/settings/index.ts";

export const getAppStatusToolDefinition = toolDefinition({
  name: "get_app_status",
  description:
    "Check how the app is doing: sync, the search index and embedding model, CPU and memory, the assistant's own tool calls, and the theme and saved custom themes. Call it before saying anything about health, speed or settings; never guess a number. Returns a summary and issues per area, the facts behind them, and the ids other settings tools take.",
  inputSchema: getAppStatusToolInputSchema,
  outputSchema: getAppStatusToolOutputSchema,
  metadata: { title: "App Status", annotations: { readOnlyHint: true } },
});

export const setAppearanceToolDefinition = toolDefinition({
  name: "set_appearance",
  description:
    "Change the theme (built-in or a saved custom one) and the interface or text size. Easy to undo: returns the previous values, so offer to switch back.",
  inputSchema: setAppearanceToolInputSchema,
  outputSchema: setAppearanceToolOutputSchema,
  lazy: true,
  metadata: { title: "Set Appearance" },
});

export const editCustomThemeToolDefinition = toolDefinition({
  name: "edit_custom_theme",
  description:
    "Create, update or delete a saved custom theme from four hex colours. Returns the theme, its contrast ratios and readability warnings; fix the colours when a warning comes back. Delete returns the removed theme so it can be made again.",
  inputSchema: editCustomThemeToolInputSchema,
  outputSchema: editCustomThemeToolOutputSchema,
  lazy: true,
  metadata: { title: "Edit Custom Theme" },
});

export const runMaintenanceToolDefinition = toolDefinition({
  name: "run_maintenance",
  description:
    "Run one upkeep action after the user approves it: sync now, rebuild or pause the search index, the indexing cool-down, switch embedding model, or clear performance history. Call get_app_status first for model ids and sizes. Returns what happened; downloads and index passes carry on in the background.",
  inputSchema: runMaintenanceToolInputSchema,
  outputSchema: runMaintenanceToolOutputSchema,
  lazy: true,
  needsApproval: true,
  metadata: { title: "Run Maintenance" },
});

export const settingsToolDefinitions = [
  getAppStatusToolDefinition,
  setAppearanceToolDefinition,
  editCustomThemeToolDefinition,
  runMaintenanceToolDefinition,
] as const;
