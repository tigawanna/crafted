import type { HelpGuide } from "../types";

export const resumes: HelpGuide = {
  slug: "resumes",
  name: "Résumés",
  summary: "Assemble, preview and export résumés from your library.",
  whatItIs:
    "A résumé is a shell that links entries from your library. The workbench has Edit, Preview, JSON, Prompt and AI tabs. Every change is recorded, so you can step back through a résumé's history.",
  goodFor: [
    "Tailoring a version per job without duplicating your data",
    "Copying the JSON into another AI tool and pasting the result back",
    "Exporting the same layout every time",
  ],
  openPath: "/resumes",
  workflows: [
    {
      title: "Tailor a résumé for a job",
      summary: "Clone, adjust, export.",
      steps: [
        {
          title: "Clone a résumé",
          detail: "Clone keeps the same library entries, so nothing is copied twice.",
        },
        { title: "Attach the job", detail: "Link a saved job as the résumé's target." },
        {
          title: "Adjust",
          detail: "Swap sections on the Edit tab, or ask the AI tab to /tailor it.",
        },
        { title: "Export", detail: "Check the Preview tab, then download the PDF." },
      ],
    },
    {
      title: "Edit with another AI tool",
      summary: "Round-trip the résumé as JSON.",
      steps: [
        {
          title: "Copy the JSON",
          detail: "Use Copy JSON, plus Copy JSON schema if the tool needs the shape.",
        },
        {
          title: "Edit elsewhere",
          detail: "Paste both into your AI tool with the job description.",
        },
        {
          title: "Import",
          detail: "Paste the result back. Import replaces this résumé after validating it.",
        },
      ],
    },
    {
      title: "Undo a change",
      summary: "Use the résumé's history.",
      steps: [
        { title: "Open history", detail: "From the résumé actions, open its history." },
        { title: "Pick a point", detail: "Undo every change after the one you want to keep." },
      ],
    },
  ],
};
