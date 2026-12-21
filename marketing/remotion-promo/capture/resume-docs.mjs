// Fictional résumé used for the CraVfted promo captures. Not a real person.
const base = {
  version: 1,
  meta: { templateId: "classic" },
  sectionOrder: [
    "header",
    "summary",
    "experience",
    "education",
    "projects",
    "talks",
    "skills",
    "notes",
  ],
  header: {
    enabled: true,
    fullName: "Amara Okafor",
    headline: "Backend Engineer",
    email: "amara@example.com",
    location: "Nairobi, Kenya",
    links: [{ label: "GitHub", url: "https://github.com/example" }],
  },
  summary: {
    enabled: true,
    text: "Backend engineer with six years of Node.js and Postgres. Builds APIs, background jobs and the dashboards that watch them.",
  },
  experience: {
    enabled: true,
    items: [
      {
        company: "Sample Logistics Co.",
        role: "Backend Engineer",
        start: "2022-03",
        end: "Present",
        bullets: [
          "Built the delivery-tracking API in NestJS and Postgres.",
          "Moved nightly batch jobs to a queue with retries and alerts.",
        ],
      },
      {
        company: "Sample Retail Ltd.",
        role: "Software Developer",
        start: "2019-06",
        end: "2022-02",
        bullets: ["Wrote the checkout service and its integration tests."],
      },
    ],
  },
  education: {
    enabled: true,
    items: [
      { school: "Sample University", degree: "BSc", field: "Computer Science", year: "2019" },
    ],
  },
  projects: {
    enabled: true,
    items: [
      {
        name: "ledger-lite",
        url: "https://github.com/example/ledger-lite",
        description: "Double-entry ledger library for Node.js.",
        tech: ["TypeScript", "Postgres"],
      },
    ],
  },
  talks: { enabled: false, items: [] },
  skills: {
    enabled: true,
    groups: [
      { name: "Backend", items: ["Node.js", "NestJS", "Postgres", "Redis"] },
      { name: "Tools", items: ["Docker", "GitHub Actions"] },
    ],
  },
  notes: { enabled: false, label: "Notes", text: "" },
};

// What an LLM sends back after "tailor this to a payments backend role".
const tailored = structuredClone(base);
tailored.header.headline = "Backend Engineer, Payments";
tailored.summary.text =
  "Backend engineer with six years of Node.js and Postgres, most recently on money-moving systems: idempotent APIs, queues with retries, and reconciliation jobs.";
tailored.experience.items[0].bullets = [
  "Built the delivery-tracking API in NestJS and Postgres.",
  "Moved nightly batch jobs to a queue with retries, idempotency keys and alerts.",
  "Added a daily reconciliation job that flags payouts missing from the bank file.",
];
// LLMs reformat dates and respell names; the import review catches both.
tailored.experience.items[0].start = "Mar 2022";
tailored.skills.groups[0].items = ["NodeJS", "NestJS", "Postgres", "Redis", "Kafka"];

export const docs = { base, tailored };
