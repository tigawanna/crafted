/* Every desktop shortcut, declared once (TanStack Hotkeys app catalog). The
   shell registers them with their actions; the shortcuts dialog lists them
   straight from here, so the cheat sheet can't drift from what really works.
   IDs are a storage contract if rebinding is added later: don't rename them. */
import { defineAppHotkeys } from "@tanstack/react-hotkeys";

const tabHotkeys = defineAppHotkeys({
  "tabs.close": {
    hotkey: { default: "Mod+W", alternates: ["Control+F4"] },
    meta: { name: "Close tab", group: "Tabs" },
  },
  "tabs.reopen": { hotkey: "Mod+Shift+T", meta: { name: "Reopen closed tab", group: "Tabs" } },
  "tabs.next": {
    hotkey: { default: "Control+Tab", alternates: ["Control+PageDown"] },
    meta: { name: "Next tab", group: "Tabs" },
  },
  "tabs.previous": {
    hotkey: { default: "Control+Shift+Tab", alternates: ["Control+PageUp"] },
    meta: { name: "Previous tab", group: "Tabs" },
  },
});

const windowHotkeys = defineAppHotkeys({
  "nav.back": {
    hotkey: { default: "Alt+ArrowLeft", mac: "Mod+[" },
    meta: { name: "Back", group: "Window" },
  },
  "nav.forward": {
    hotkey: { default: "Alt+ArrowRight", mac: "Mod+]" },
    meta: { name: "Forward", group: "Window" },
  },
  // Handled by the shared SidebarProvider; declared here so it is listed.
  "view.sidebar": { hotkey: "Mod+B", meta: { name: "Toggle sidebar", group: "Window" } },
  "app.settings": { hotkey: "Mod+,", meta: { name: "Settings", group: "Window" } },
  "app.reload": { hotkey: "Mod+R", meta: { name: "Reload window", group: "Window" } },
  "app.quit": { hotkey: "Mod+Q", meta: { name: "Quit", group: "Window" } },
  "help.shortcuts": { hotkey: "?", meta: { name: "Keyboard shortcuts", group: "Help" } },
  "help.open": { hotkey: "F1", meta: { name: "Help", group: "Help" } },
});

/** One palette, two ways in: library search, or ">" for every command. */
const paletteHotkeys = defineAppHotkeys({
  "palette.search": { hotkey: "Mod+K", meta: { name: "Search the library", group: "Search" } },
  "palette.commands": {
    hotkey: "Mod+Shift+P",
    meta: { name: "Run a command", group: "Search" },
  },
});

/** "G then a letter" jumps, as in Gmail and GitHub. */
const goHotkeys = defineAppHotkeys({
  "go.dashboard": { hotkey: ["G", "D"], meta: { name: "Dashboard", group: "Go to" } },
  "go.resumes": { hotkey: ["G", "R"], meta: { name: "Résumés", group: "Go to" } },
  "go.jobs": { hotkey: ["G", "J"], meta: { name: "Jobs", group: "Go to" } },
  "go.coverLetters": { hotkey: ["G", "C"], meta: { name: "Cover letters", group: "Go to" } },
  "go.answers": { hotkey: ["G", "A"], meta: { name: "Application answers", group: "Go to" } },
  "go.skills": { hotkey: ["G", "S"], meta: { name: "Assistant skills", group: "Go to" } },
  "go.experiences": { hotkey: ["G", "E"], meta: { name: "Experiences", group: "Go to" } },
  "go.notes": { hotkey: ["G", "N"], meta: { name: "Notes", group: "Go to" } },
  "go.help": { hotkey: ["G", "H"], meta: { name: "Help", group: "Go to" } },
  "go.whatsNew": { hotkey: ["G", "W"], meta: { name: "What's new", group: "Go to" } },
  "go.feedback": { hotkey: ["G", "F"], meta: { name: "Feedback", group: "Go to" } },
});

export const appHotkeys = defineAppHotkeys({
  ...paletteHotkeys,
  ...tabHotkeys,
  ...windowHotkeys,
  ...goHotkeys,
});

/** Where each "Go to" shortcut leads. */
export const GO_TARGETS = [
  { id: "go.dashboard", path: "/" },
  { id: "go.resumes", path: "/resumes" },
  { id: "go.jobs", path: "/jobs" },
  { id: "go.coverLetters", path: "/cover-letters" },
  { id: "go.answers", path: "/application-answers" },
  { id: "go.skills", path: "/assistant-skills" },
  { id: "go.experiences", path: "/experiences" },
  { id: "go.notes", path: "/notes" },
  { id: "go.help", path: "/help" },
  { id: "go.whatsNew", path: "/whats-new" },
  { id: "go.feedback", path: "/feedback" },
] as const satisfies ReadonlyArray<{ id: keyof typeof appHotkeys; path: string }>;

declare module "@tanstack/react-hotkeys" {
  interface Register {
    appHotkeys: typeof appHotkeys;
  }
}
