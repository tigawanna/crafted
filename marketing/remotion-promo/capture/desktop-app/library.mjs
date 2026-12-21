// Fictional library for the desktop promo: the same Amara Okafor as the web
// cut (../resume-docs.mjs), a little richer so search by meaning has something
// to find. Not a real person. Written through the app's MCP `write_rows`.
import { randomUUID } from "node:crypto";

const ids = {
  logistics: randomUUID(),
  retail: randomUUID(),
};

const experienceBullets = [
  [ids.logistics, "Built the delivery-tracking API in NestJS and Postgres."],
  [ids.logistics, "Moved nightly batch jobs to a queue with retries and alerts."],
  [
    ids.logistics,
    "Added a daily reconciliation job that flags payouts missing from the bank file.",
  ],
  [ids.logistics, "Set up dashboards and on-call alerts for the dispatch services."],
  [ids.retail, "Wrote the checkout service and its integration tests."],
  [ids.retail, "Added mobile-money and card payments to the checkout."],
];

const skills = ["Node.js", "NestJS", "Postgres", "Redis", "Docker", "GitHub Actions"];

const insert = ({ collection, row, key }) => ({ type: "insert", collection, key, row });

export const libraryOps = [
  insert({
    collection: "resumeExperience",
    key: ids.logistics,
    row: {
      company: "Sample Logistics Co.",
      role: "Backend Engineer",
      location: "Nairobi, Kenya",
      startDate: "2022-03",
      endDate: "",
      sortOrder: 0,
    },
  }),
  insert({
    collection: "resumeExperience",
    key: ids.retail,
    row: {
      company: "Sample Retail Ltd.",
      role: "Software Developer",
      location: "Nairobi, Kenya",
      startDate: "2019-06",
      endDate: "2022-02",
      sortOrder: 1,
    },
  }),
  ...experienceBullets.map(([experienceId, text], sortOrder) =>
    insert({ collection: "resumeExperienceBullet", row: { experienceId, text, sortOrder } }),
  ),
  insert({
    collection: "resumeSummary",
    row: {
      text: "Backend engineer with six years of Node.js and Postgres. Builds APIs, background jobs and the dashboards that watch them.",
      sortOrder: 0,
    },
  }),
  insert({
    collection: "resumeEducation",
    row: {
      school: "Sample University",
      degree: "BSc",
      field: "Computer Science",
      startDate: "2015",
      endDate: "2019",
      description: "",
      sortOrder: 0,
    },
  }),
  insert({
    collection: "resumeProject",
    row: {
      name: "ledger-lite",
      description: "Double-entry ledger library for Node.js.",
      tech: "TypeScript, Postgres",
      url: "https://github.com/example/ledger-lite",
      homepageUrl: "",
      sortOrder: 0,
    },
  }),
  insert({
    collection: "resumeContact",
    row: { type: "email", label: "Email", value: "amara@example.com", sortOrder: 0 },
  }),
  insert({
    collection: "resumeContact",
    row: { type: "location", label: "Location", value: "Nairobi, Kenya", sortOrder: 1 },
  }),
  insert({
    collection: "resumeLink",
    row: { label: "GitHub", url: "https://github.com/example", sortOrder: 0 },
  }),
  ...skills.map((name, sortOrder) =>
    insert({ collection: "resumeSkill", row: { name, sortOrder } }),
  ),
];

// The posting an agent saves with `save_job`. Fictional employer.
export const job = {
  title: "Backend Engineer, Payments",
  company: "Sample Fintech Ltd.",
  location: "Nairobi, Kenya (hybrid)",
  url: "https://example.com/careers/backend-payments",
  description: [
    "We move money for small businesses across East Africa.",
    "You will build idempotent payment APIs in Node.js and Postgres, run queues with retries, and own the reconciliation jobs that match our ledger to bank and mobile-money statements.",
    "Nice to have: Redis, Kafka, on-call experience.",
  ].join("\n\n"),
};

// What the agent searches for before it picks bullets.
export const searchQuery = "reconciling payments and moving money safely";

// What the user types into Ctrl+K: no keyword in common with the bullets it finds.
export const paletteQuery = "when things break at night";
