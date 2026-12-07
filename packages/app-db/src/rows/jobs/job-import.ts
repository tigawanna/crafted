/* One-off import: turn résumés' legacy job descriptions into job rows. */
import type { AppDb } from "../../collections/types";
import { insertJob } from "./job-rows";
import { attachJobToResume, legacyJobDescription, normalizeJobDescription } from "./job-links";

function guessCompanyFromDescription(text: string) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  for (const line of lines.slice(0, 12)) {
    const labeled = line.match(/^(?:company|employer|organization|org)\s*[:\-–]\s*(.+)$/i);
    const value = labeled?.[1]?.trim();
    if (value && value.length <= 80) return value;
  }
  const first = lines[0];
  if (first && first.length <= 60 && !first.includes(".") && first.split(/\s+/).length <= 8) {
    return first;
  }
  return "";
}

function guessCompanyFromResume(name: string, description: string) {
  const fromDescription = guessCompanyFromDescription(description);
  if (fromDescription) return fromDescription;
  const trimmed = name.trim();
  if (trimmed && !/^(untitled|new resume|resume|copy)(\s|$)/i.test(trimmed)) return trimmed;
  return "";
}

export type JobImportGroup = {
  key: string;
  description: string;
  resumeIds: string[];
  resumeNames: string[];
  suggestedCompany: string;
  existingJobId: string | null;
};

/** Résumés still carrying a legacy pasted posting and not linked to a live job row. */
export function listJobImportGroups(db: AppDb): JobImportGroup[] {
  const jobs = db.collections.job.toArray;
  const groups = new Map<string, JobImportGroup>();

  for (const resume of db.collections.resume.toArray) {
    const description = legacyJobDescription(resume);
    if (!description) continue;
    if (resume.jobId && jobs.some((job) => job.id === resume.jobId)) continue;

    const key = normalizeJobDescription(description);
    const existing = jobs.find((job) => normalizeJobDescription(job.description) === key);
    const suggested = guessCompanyFromResume(resume.name, description);
    const group = groups.get(key);
    if (group) {
      group.resumeIds.push(resume.id);
      group.resumeNames.push(resume.name);
      if (!group.suggestedCompany && suggested) group.suggestedCompany = suggested;
      continue;
    }
    groups.set(key, {
      key,
      description,
      resumeIds: [resume.id],
      resumeNames: [resume.name],
      suggestedCompany: suggested || existing?.company || "",
      existingJobId: existing?.id ?? null,
    });
  }

  return [...groups.values()];
}

export function importJobsFromResumeGroups(
  db: AppDb,
  userId: string | null | undefined,
  groups: ReadonlyArray<JobImportGroup>,
  selections: ReadonlyArray<{ key: string; company: string; title?: string }>,
) {
  let created = 0;
  let reused = 0;
  let attached = 0;
  let skipped = 0;

  for (const selection of selections) {
    const group = groups.find((item) => item.key === selection.key);
    if (!group) {
      skipped += 1;
      continue;
    }

    const existing = group.existingJobId ? db.collections.job.get(group.existingJobId) : undefined;
    let jobId: string;
    if (existing) {
      reused += 1;
      jobId = existing.id;
    } else {
      jobId = insertJob(db, userId, {
        company: selection.company,
        description: group.description,
        title: selection.title,
      }).id;
      created += 1;
    }

    for (const resumeId of group.resumeIds) {
      attachJobToResume(db, resumeId, jobId);
      attached += 1;
    }
  }

  return { created, reused, attached, skipped };
}
