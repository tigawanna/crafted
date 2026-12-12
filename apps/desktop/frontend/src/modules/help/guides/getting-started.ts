import type { HelpGuide } from "../types";

export const gettingStarted: HelpGuide = {
  slug: "getting-started",
  name: "Getting started",
  summary: "How Cravfted keeps your résumé as data you own.",
  whatItIs:
    "Cravfted stores your résumé as structured sections instead of a document. Experiences, education, skills and the rest live in a library on this device, and each résumé picks the pieces it needs. Export the same clean PDF every time.",
  goodFor: [
    "Keeping several tailored résumés without copy-pasting",
    "Editing with any AI tool, since everything is plain JSON",
    "Working offline: the library lives on this device",
  ],
  openPath: "/",
  workflows: [
    {
      title: "Make your first résumé",
      summary: "From an empty library to a PDF.",
      steps: [
        {
          title: "Add your experience",
          detail: "Open Resume Data → Experiences and add your roles.",
        },
        {
          title: "Create a résumé",
          detail: "Open Resumes and create one. Give it a name only you see, like “Frontend 2026”.",
        },
        {
          title: "Link sections",
          detail:
            "On the Edit tab, attach the experiences, education and skills this résumé should use.",
        },
        { title: "Export", detail: "Check the Preview tab, then download the PDF." },
      ],
    },
  ],
  tips: [
    "Pages open in tabs. Pin the ones you use most from the tab's right-click menu.",
    "Press ? anywhere for keyboard shortcuts.",
  ],
};
