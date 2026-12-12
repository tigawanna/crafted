import type { HelpQuestion } from "./types";

/* Questions on the Help page. Add, edit or reorder freely. */
export const HELP_FAQ: HelpQuestion[] = [
  {
    question: "Where is my data stored?",
    answer:
      "On this device, in a local database. Nothing leaves it unless you turn on sync or export a file.",
    guide: "sync-and-backup",
  },
  {
    question: "Do I need an account?",
    answer: "No. Everything works without one. An account is only needed to sync with the web app.",
    guide: "sync-and-backup",
  },
  {
    question: "Does the AI assistant cost anything?",
    answer:
      "It uses your own OpenRouter key, so OpenRouter bills you for what you use. Cravfted doesn't add a charge, and the key stays on this device.",
    guide: "ai-assistant",
  },
  {
    question: "If I edit an experience, do my other résumés change?",
    answer:
      "Yes. Résumés link to library entries rather than copying them, so one edit shows everywhere that entry is used.",
    guide: "resume-data",
  },
  {
    question: "Can I edit my résumé in ChatGPT or another tool?",
    answer:
      "Yes. Copy the JSON (and the schema), edit it anywhere, then import the result back. Import validates it first.",
    guide: "resumes",
  },
  {
    question: "How do I undo a mistake?",
    answer:
      "Ctrl+Z works while editing. For bigger changes, open the résumé's history and undo every change after a chosen point.",
    guide: "resumes",
  },
];
