/* Which page shows what an agent just changed. */
import { layoutReferencedIds, type ResumeLayout } from "@repo/isomorphic/resume/layout";
import type { AgentWrite } from "../agents-client";

type ResumeRow = { id: string; layout?: ResumeLayout | null; updatedAt: number };

/** Pages for one row: the row's id goes on the end. */
const ROW_PAGES: Record<string, string> = {
  job: "/jobs/",
  coverLetter: "/cover-letters/",
  assistantSkill: "/assistant-skills/",
  resumeExperience: "/experiences/",
};

/** Library pages, for a row no résumé uses. */
const LIST_PAGES: Record<string, string> = {
  resume: "/resumes",
  job: "/jobs",
  coverLetter: "/cover-letters",
  assistantSkill: "/assistant-skills",
  applicationAnswer: "/application-answers",
  resumeExperience: "/experiences",
  resumeExperienceBullet: "/experiences",
  resumeEducation: "/education",
  resumeEducationBullet: "/education",
  resumeProject: "/resume-projects",
  resumeSkill: "/skill-groups",
  resumeSkillGroup: "/skill-groups",
  resumeContact: "/contacts",
  resumeLink: "/links",
  resumeSummary: "/summaries",
  resumeNote: "/notes",
  resumeTalk: "/talks",
  resumeLanguage: "/languages",
  resumeCertification: "/certifications",
  resumeVolunteer: "/volunteers",
};

export function resumeIdOf({ path }: { path: string }): string | null {
  return /^\/resumes\/([^/?#]+)/.exec(path)?.[1] ?? null;
}

function resumeHref(id: string): string {
  return `/resumes/${id}?tab=preview`;
}

/**
 * The page to show for these writes, or null when none fits. A library row can
 * sit on many résumés: the one on screen wins, then the one last followed, then
 * the newest.
 */
export function pageForWrites({
  writes,
  resumes,
  current,
  previous,
}: {
  writes: AgentWrite[];
  resumes: ResumeRow[];
  /** The path on screen. */
  current: string;
  /** The page followed before this one. */
  previous: string | null;
}): string | null {
  const resume = writes.filter((write) => write.collection === "resume").at(-1);
  if (resume) return resume.type === "delete" ? "/resumes" : resumeHref(resume.key);

  const keys = new Set(writes.map((write) => write.key));
  const using = resumes
    .filter((row) => {
      if (!row.layout) return false;
      return [...layoutReferencedIds(row.layout)].some((id) => keys.has(id));
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
  for (const path of [current, previous]) {
    const id = path ? resumeIdOf({ path }) : null;
    if (id && using.some((row) => row.id === id)) return resumeHref(id);
  }

  const last = writes.at(-1);
  if (!last) return null;
  const rowPage = ROW_PAGES[last.collection];
  if (rowPage && using.length === 0 && last.type !== "delete") return `${rowPage}${last.key}`;
  const [newest] = using;
  if (newest) return resumeHref(newest.id);
  return LIST_PAGES[last.collection] ?? null;
}

/** True when the page on screen already shows `target`. */
export function isShowing({ target, current }: { target: string; current: string }): boolean {
  const [targetPath] = target.split("?");
  const [path = "", search = ""] = current.split("#")[0]?.split("?") ?? [];
  if (path.replace(/\/$/, "") !== targetPath) return false;
  if (!resumeIdOf({ path })) return true;
  // The AI tab has its own live preview.
  const tab = new URLSearchParams(search).get("tab");
  return tab === "preview" || tab === "ai";
}
