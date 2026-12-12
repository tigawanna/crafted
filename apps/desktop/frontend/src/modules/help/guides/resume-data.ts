import type { HelpGuide } from "../types";

export const resumeData: HelpGuide = {
  slug: "resume-data",
  name: "Resume data",
  summary: "Your library of reusable sections.",
  whatItIs:
    "Resume Data holds every section once: experiences, education, projects, skills, certifications, talks, volunteering, languages, contacts, links, summaries and notes. Résumés link to these entries, so editing one updates every résumé that uses it.",
  goodFor: [
    "Writing each role once and reusing it",
    "Keeping several summaries and choosing one per résumé",
    "Fixing a typo everywhere at once",
  ],
  openPath: "/experiences",
  workflows: [
    {
      title: "Add an experience",
      summary: "One role, ready to reuse.",
      steps: [
        { title: "Open Experiences", detail: "Sidebar → Resume Data → Experiences." },
        { title: "Create an entry", detail: "Fill in company, role and dates, then add bullets." },
        { title: "Use it", detail: "Link it from any résumé's Edit tab." },
      ],
    },
  ],
  tips: ["Footer notes are good for a condensed cover letter at the bottom of a résumé."],
};
