import type { HelpGuide } from "../types";

export const syncAndBackup: HelpGuide = {
  slug: "sync-and-backup",
  name: "Sync and backup",
  summary: "Keep this device and the web app in step, or keep a JSON copy.",
  whatItIs:
    "Your library lives on this device first. Sign in to sync it with the web app through your account; sync is off until you turn it on. You can also download a JSON backup at any time and restore it here or on the web.",
  goodFor: ["Working on desktop and web", "Keeping your own copy of your data"],
  openPath: "/settings",
  workflows: [
    {
      title: "Turn on sync",
      summary: "Sign in, then switch it on.",
      steps: [
        {
          title: "Sign in",
          detail:
            "Use “Sign in to sync” in the sidebar or the status bar. It finishes in your browser.",
        },
        { title: "Switch it on", detail: "Settings → Sync → Managed sync." },
        {
          title: "Check it",
          detail: "The status bar shows when it last synced and what's waiting.",
        },
      ],
    },
    {
      title: "Back up to a file",
      summary: "A JSON copy you keep.",
      steps: [
        { title: "Download", detail: "Settings → Local backup → download." },
        { title: "Restore", detail: "Restore rows from a backup made here or on the web." },
        {
          title: "Reset",
          detail:
            "Delete every library row on this device and start from zero. Settings stay. With sync on, the deletes reach your account.",
        },
      ],
    },
  ],
};
