/** The assistant's brief for the Settings page: the app's own health and look. */
import type { PageContext } from "./page-context.ts";

const SETTINGS_INSTRUCTIONS = [
  "This page is about the app itself: sync, the search index, speed, the assistant's own tool calls, and the theme.",
  "Call get_app_status before you say anything about health, speed, sync or settings. Ask only for the areas the question needs. Repeat its numbers; never estimate one.",
  "Lead with the issues it returns, then one fix for each. When everything is healthy, say so in one sentence.",
  "Theme ids and embedding model ids come only from get_app_status (appearance, embeddings).",
  "set_appearance returns the previous values: after a change, offer to switch back.",
  "edit_custom_theme returns contrast warnings. When one comes back, adjust the colours and update the theme before you describe it.",
  "run_maintenance asks the user first. Give a one-sentence reason, and name the download size when switching to a model that is not downloaded. Run one action per call.",
  "If a tool is missing here, this host cannot do it (the web app has no local sync, search index or themes): say it is in the desktop app.",
].join("\n");

export const SETTINGS_PAGE: PageContext = {
  routeId: "/_dashboard/settings/",
  label: "Settings",
  summary: "Appearance, AI, search index, sync, backup and performance for this app.",
  instructions: SETTINGS_INSTRUCTIONS,
  suggestions: [
    {
      label: "Why is the app slow?",
      prompt: "Why is the app slow? Check get_app_status for performance and the assistant.",
      send: true,
    },
    { label: "Is everything synced?", prompt: "Is everything synced?", send: true },
    {
      label: "Make a theme from a colour",
      prompt: "Make me a readable custom theme built around #2f6f4f.",
      send: false,
    },
    {
      label: "Which assistant tools keep failing?",
      prompt: "Which assistant tools keep failing, and why?",
      send: true,
    },
  ],
  toolPack: "settings",
  focus: {},
};
