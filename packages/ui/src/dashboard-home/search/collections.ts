/* What the dashboard search looks in, and how each kind of row is shown as a hit. */

export type SearchCollectionKey =
  | "resume"
  | "job"
  | "resumeExperience"
  | "resumeExperienceBullet"
  | "resumeProject"
  | "resumeEducation"
  | "resumeSkillGroup"
  | "resumeSummary"
  | "savedProject"
  | "coverLetter"
  | "applicationAnswer";

export type SearchRow = Record<string, unknown>;

type CollectionConfig = {
  key: SearchCollectionKey;
  label: string;
  fields: (row: SearchRow) => string;
  title: (row: SearchRow) => string;
  subtitle?: (row: SearchRow) => string;
  href?: (row: SearchRow) => string;
};

/** Joins the present values as text; missing fields are skipped. */
function text(...values: unknown[]) {
  return values
    .filter((value) => value !== undefined && value !== null && value !== "")
    .map(String)
    .join(" ");
}

export const SEARCH_COLLECTIONS: CollectionConfig[] = [
  {
    key: "resume",
    label: "Resumes",
    fields: (r) => text(r.name, r.fullName, r.headline, r.description, r.searchableText),
    title: (r) => text(r.name || r.fullName || r.id),
    subtitle: (r) => text(r.headline),
    href: (r) => `/resumes/${text(r.id)}`,
  },
  {
    key: "job",
    label: "Jobs",
    fields: (r) => text(r.company, r.title, r.description, r.notes, r.searchableText, r.location),
    title: (r) => text(r.title, r.company ? `— ${text(r.company)}` : "") || text(r.id),
    subtitle: (r) => text(r.status),
    href: (r) => `/jobs/${text(r.id)}`,
  },
  {
    key: "resumeExperience",
    label: "Experiences",
    fields: (r) => text(r.company, r.role, r.location, r.searchableText),
    title: (r) => text(r.role || r.company || r.id),
    subtitle: (r) => text(r.company),
    href: (r) => `/experiences/${text(r.id)}`,
  },
  {
    key: "resumeExperienceBullet",
    label: "Bullets",
    fields: (r) => text(r.text, r.searchableText),
    title: (r) => text(r.text || r.id),
  },
  {
    key: "resumeProject",
    label: "Projects",
    fields: (r) => text(r.name, r.description, r.searchableText),
    title: (r) => text(r.name || r.id),
  },
  {
    key: "resumeEducation",
    label: "Education",
    fields: (r) => text(r.school, r.degree, r.field, r.searchableText),
    title: (r) => text(r.degree || r.school || r.id),
    subtitle: (r) => text(r.school),
  },
  {
    key: "resumeSkillGroup",
    label: "Skill groups",
    fields: (r) => text(r.name, r.searchableText),
    title: (r) => text(r.name || r.id),
  },
  {
    key: "resumeSummary",
    label: "Summaries",
    fields: (r) => text(r.text, r.searchableText),
    title: (r) => text(r.text || r.id).slice(0, 80),
  },
  {
    key: "savedProject",
    label: "Saved projects",
    fields: (r) => text(r.name, r.description, r.searchableText),
    title: (r) => text(r.name || r.id),
  },
  {
    key: "coverLetter",
    label: "Cover letters",
    fields: (r) => text(r.title, r.body, r.searchableText),
    title: (r) => text(r.title || r.id),
  },
  {
    key: "applicationAnswer",
    label: "Application answers",
    fields: (r) => text(r.question, r.answer, r.searchableText),
    title: (r) => text(r.question || r.id),
  },
];

export const DEFAULT_SEARCH_SELECTED: SearchCollectionKey[] = ["resume", "job", "resumeExperience"];
