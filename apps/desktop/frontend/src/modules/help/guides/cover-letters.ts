import type { HelpGuide } from "../types";

export const coverLetters: HelpGuide = {
  slug: "cover-letters",
  name: "Cover letters and answers",
  summary: "Letters and application answers, with AI help.",
  whatItIs:
    "Cover letters are written in Markdown with a live preview, and export to PDF or copy to Docs. Application answers keep the questions an application asks, with your answers, so you can reuse them.",
  goodFor: [
    "Reusing good answers across applications",
    "Drafting a letter from a résumé and a job",
  ],
  openPath: "/cover-letters",
  workflows: [
    {
      title: "Draft a cover letter",
      summary: "Let the assistant start it.",
      steps: [
        { title: "Ask the assistant", detail: "In the résumé assistant, try /cover-letter." },
        {
          title: "Edit",
          detail: "Open it under Cover letters. Markdown works and it saves as you type.",
        },
        { title: "Send", detail: "Export a PDF, or copy it into Google Docs." },
      ],
    },
    {
      title: "Answer application questions",
      summary: "Starting points for each question.",
      steps: [
        { title: "Paste the questions", detail: "In the résumé assistant, try /answer-questions." },
        {
          title: "Keep the good ones",
          detail: "Save answers under Application answers to reuse later.",
        },
      ],
    },
  ],
};
