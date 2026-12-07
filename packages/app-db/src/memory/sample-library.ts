/* Deterministic sample library for Storybook, tests, and the desktop demo DB. */
import type { MemorySeed } from "./create-memory-app-db";

const USER_ID = "sample-user";
/** 2026-11-02T09:00:00Z; rows step back one day each so ordering is stable. */
const BASE = Date.UTC(2026, 10, 2, 9);
const DAY = 86_400_000;

function stamps({ daysAgo }: { daysAgo: number }) {
  const at = BASE - daysAgo * DAY;
  return { createdAt: at, updatedAt: at, searchableText: "" };
}

export const sampleLibrarySeed = {
  resume: [
    {
      id: "resume-frontend",
      userId: USER_ID,
      name: "Frontend engineer",
      fullName: "Amina Otieno",
      headline: "Frontend engineer · React, TypeScript",
      description: "Product-minded engineer who ships accessible UI.",
      templateId: "classic",
      ...stamps({ daysAgo: 0 }),
    },
    {
      id: "resume-fullstack",
      userId: USER_ID,
      name: "Full-stack (startup)",
      fullName: "Amina Otieno",
      headline: "Full-stack engineer · Node, Postgres",
      description: "Builds end to end, from schema to screen.",
      templateId: "classic",
      ...stamps({ daysAgo: 3 }),
    },
    {
      id: "resume-lead",
      userId: USER_ID,
      name: "Tech lead",
      fullName: "Amina Otieno",
      headline: "",
      description: "",
      templateId: "classic",
      ...stamps({ daysAgo: 9 }),
    },
  ],
  resumeExperience: [
    {
      id: "exp-acme",
      userId: USER_ID,
      company: "Acme Payments",
      role: "Senior frontend engineer",
      startDate: "2023-02",
      endDate: "",
      location: "Nairobi (remote)",
      sortOrder: 0,
      ...stamps({ daysAgo: 1 }),
    },
    {
      id: "exp-lumen",
      userId: USER_ID,
      company: "Lumen Health",
      role: "Software engineer",
      startDate: "2020-06",
      endDate: "2023-01",
      location: "Kampala",
      sortOrder: 1,
      ...stamps({ daysAgo: 2 }),
    },
  ],
  resumeEducation: [
    {
      id: "edu-uon",
      userId: USER_ID,
      school: "University of Nairobi",
      degree: "BSc",
      field: "Computer Science",
      startDate: "2015",
      endDate: "2019",
      description: "",
      sortOrder: 0,
      ...stamps({ daysAgo: 4 }),
    },
  ],
  resumeSkillGroup: [
    { id: "skills-web", userId: USER_ID, name: "Web", sortOrder: 0, ...stamps({ daysAgo: 5 }) },
    { id: "skills-data", userId: USER_ID, name: "Data", sortOrder: 1, ...stamps({ daysAgo: 5 }) },
  ],
  resumeLink: [
    {
      id: "link-github",
      userId: USER_ID,
      label: "GitHub",
      url: "https://github.com/example",
      sortOrder: 0,
      ...stamps({ daysAgo: 6 }),
    },
  ],
  resumeSummary: [
    {
      id: "summary-main",
      userId: USER_ID,
      text: "Engineer with seven years of shipping web products used by millions.",
      sortOrder: 0,
      ...stamps({ daysAgo: 7 }),
    },
  ],
  resumeNote: [
    {
      id: "note-cover",
      userId: USER_ID,
      label: "Short cover letter",
      text: "I'd love to help your team ship faster without breaking things.",
      sortOrder: 0,
      ...stamps({ daysAgo: 8 }),
    },
  ],
} satisfies MemorySeed;
