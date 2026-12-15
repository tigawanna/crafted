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

/** A list-only page opened on one row: the list reads `open` and shows that row's edit sheet. */
function openIn(path: string) {
  return (r: SearchRow) => `${path}?open=${encodeURIComponent(text(r.id))}`;
}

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
    href: (r) => (r.experienceId ? `/experiences/${text(r.experienceId)}` : "/experiences"),
  },
  {
    key: "resumeProject",
    label: "Projects",
    fields: (r) => text(r.name, r.description, r.searchableText),
    title: (r) => text(r.name || r.id),
    href: openIn("/resume-projects"),
  },
  {
    key: "resumeEducation",
    label: "Education",
    fields: (r) => text(r.school, r.degree, r.field, r.searchableText),
    title: (r) => text(r.degree || r.school || r.id),
    subtitle: (r) => text(r.school),
    href: openIn("/education"),
  },
  {
    key: "resumeSkillGroup",
    label: "Skill groups",
    fields: (r) => text(r.name, r.searchableText),
    title: (r) => text(r.name || r.id),
    href: openIn("/skill-groups"),
  },
  {
    key: "resumeSummary",
    label: "Summaries",
    fields: (r) => text(r.text, r.searchableText),
    title: (r) => text(r.text || r.id).slice(0, 80),
    href: openIn("/summaries"),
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
    href: (r) => `/cover-letters/${text(r.id)}`,
  },
  {
    key: "applicationAnswer",
    label: "Application answers",
    fields: (r) => text(r.question, r.answer, r.searchableText),
    title: (r) => text(r.question || r.id),
    // Answers are edited inline, so the hit filters the page to its question.
    href: (r) => `/application-answers?q=${encodeURIComponent(text(r.question).slice(0, 60))}`,
  },
];

export const DEFAULT_SEARCH_SELECTED: SearchCollectionKey[] = ["resume", "job", "resumeExperience"];
