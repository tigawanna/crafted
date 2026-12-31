/* User-facing release notes for "What's new". Newest first. Add an entry per
   release; `id` is what marks the notes as read, so give each entry a new one.
   Write for people using the app, not for developers: what they can now do. */

export type ChangelogGroup = {
  title: "Added" | "Changed" | "Fixed";
  items: string[];
};

export type ChangelogRelease = {
  /** Unique and stable: a version like "0.2.0", or a date while unversioned. */
  id: string;
  /** Shown as the heading, e.g. "0.1.0" or "Preview". */
  label: string;
  date: string;
  headline: string;
  groups: ChangelogGroup[];
};

export const CHANGELOG: ChangelogRelease[] = [
  {
    id: "2026-12-31-agents",
    label: "Preview",
    date: "2026-12-31",
    headline: "Watch your agent work",
    groups: [
      {
        title: "Added",
        items: [
          "While Claude Code or another agent edits a résumé, the app opens its preview and highlights each change.",
          "The status bar says what the agent is doing, and when it has finished.",
          "Follow agent waits while you type and stops when you go to another page. You can turn it off.",
          "Settings → Agents: the command to connect an agent, and a switch for letting agents work in the open app.",
        ],
      },
      {
        title: "Changed",
        items: [
          "Agents can work in the open app by default, and their edits show at once.",
          "You can open or close Cravfted while an agent is working.",
        ],
      },
      {
        title: "Fixed",
        items: [
          "An open résumé no longer puts its old text back over an edit made by an agent or another device.",
        ],
      },
    ],
  },
  {
    id: "2026-12-12-sync-server",
    label: "Preview",
    date: "2026-12-12",
    headline: "Sync with your own server",
    groups: [
      {
        title: "Added",
        items: [
          "Settings → Sync server: keep Cravfted cloud, or sync with your own server instead.",
          "Your own server can use its own access token, kept in your system keychain, or your Cravfted sign-in.",
          "Switching servers backs up your library first, then moves it across.",
          "Changes the server refused are listed on the events page, where you can retry or discard them.",
          "The Sync events page counts down to the next background sync, which runs every 15 minutes.",
          "Install scripts for Linux, macOS and Windows.",
        ],
      },
      {
        title: "Fixed",
        items: ["On Linux, the app could start on sample data instead of your library."],
      },
    ],
  },
  {
    id: "2026-12-12",
    label: "Preview",
    date: "2026-12-12",
    headline: "Tabs, menus and help",
    groups: [
      {
        title: "Added",
        items: [
          "Pages open in tabs that come back next time. Pin the ones you use most.",
          "A menu bar with File, Edit, View, Go and Help, and a status bar showing sync.",
          "Keyboard shortcuts: press ? to see them all, or G then a letter to jump to a page.",
          "A Help centre with starter guides, What's new, and a feedback page.",
          "The AI assistant: a dashboard assistant, an AI tab in every résumé, and Settings → AI.",
          "Cover letters, application answers and assistant skills pages.",
        ],
      },
    ],
  },
  {
    id: "2026-12-09",
    label: "Preview",
    date: "2026-12-09",
    headline: "Sync with the web app",
    groups: [
      {
        title: "Added",
        items: [
          "Managed sync: sign in and your library stays in step with the web app.",
          "Your library is stored in a local database on this device.",
        ],
      },
      {
        title: "Changed",
        items: ["Local history is trimmed after each clean sync, so it stays small."],
      },
    ],
  },
  {
    id: "2026-12-08",
    label: "Preview",
    date: "2026-12-08",
    headline: "Settings, backup and history",
    groups: [
      {
        title: "Added",
        items: [
          "Download a JSON backup of your library, and restore one made here or on the web.",
          "Settings for theme, colours and size.",
          "Résumé history: undo every change after a chosen point.",
          "A collapsible sidebar with your account.",
        ],
      },
    ],
  },
  {
    id: "2026-12-07",
    label: "Preview",
    date: "2026-12-07",
    headline: "The résumé workbench",
    groups: [
      {
        title: "Added",
        items: ["Edit, Preview, JSON and Prompt tabs for every résumé."],
      },
    ],
  },
];
