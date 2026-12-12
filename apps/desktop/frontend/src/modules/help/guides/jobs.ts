import type { HelpGuide } from "../types";

export const jobs: HelpGuide = {
  slug: "jobs",
  name: "Jobs",
  summary: "Track postings and tailor against them.",
  whatItIs:
    "Jobs keeps the postings you're applying to, separate from résumés. Paste a description to save one; company, title and the rest are optional. Attach a job to a résumé when you tailor it.",
  goodFor: [
    "Keeping job descriptions next to the résumé you sent",
    "Giving the AI assistant the posting to tailor against",
  ],
  openPath: "/jobs",
  workflows: [
    {
      title: "Save a posting",
      summary: "Paste and go.",
      steps: [
        { title: "Open Jobs", detail: "Create a job and paste the description." },
        {
          title: "Fill in details",
          detail: "Add company, title, location or pay if you have them.",
        },
        {
          title: "Tailor",
          detail: "Attach it to a résumé, then ask the AI tab for a /fit-analysis or to /tailor.",
        },
      ],
    },
  ],
};
