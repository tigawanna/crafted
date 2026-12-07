/* Links between jobs and résumés, plus job search and previews. */
import { z } from "zod";
import type { AppDb } from "../../collections/types";
import type { Job, Resume } from "../../schemas";
import { nowMs } from "../row-helpers";
import type { JobDraft } from "./job-draft";
import { insertJob, updateJob } from "./job-rows";

export function normalizeJobDescription(text: string) {
  return text.trim().replace(/\s+/g, " ");
}

const LEGACY_JOB_DESCRIPTION_KEY = "jobDescription";
const legacyJobDescriptionSchema = z.object({ [LEGACY_JOB_DESCRIPTION_KEY]: z.string() });

export function legacyJobDescription(resume: object): string {
  const parsed = legacyJobDescriptionSchema.safeParse(resume);
  return parsed.success ? parsed.data[LEGACY_JOB_DESCRIPTION_KEY].trim() : "";
}

export function attachJobToResume(db: AppDb, resumeId: string, jobId: string | null) {
  if (!db.collections.resume.has(resumeId)) {
    throw new Error(`Resume ${resumeId} was not found.`);
  }
  if (jobId && !db.collections.job.has(jobId)) {
    throw new Error(`Job ${jobId} was not found.`);
  }
  db.collections.resume.update(resumeId, (row) => {
    row.jobId = jobId;
    // Updates merge into the stored row, so a deleted key would survive; blank it instead.
    if (Object.hasOwn(row, LEGACY_JOB_DESCRIPTION_KEY)) {
      Reflect.set(row, LEGACY_JOB_DESCRIPTION_KEY, "");
    }
    row.updatedAt = nowMs();
  });
}

/** Saves the résumé's target job: edits the linked job, or creates one and links it. */
export function saveResumeTargetJob(
  db: AppDb,
  userId: string | null | undefined,
  resumeId: string,
  draft: JobDraft,
): Job {
  const resume = db.collections.resume.get(resumeId);
  if (!resume) {
    throw new Error(`Resume ${resumeId} was not found.`);
  }
  const linked = resume.jobId ? db.collections.job.get(resume.jobId) : undefined;
  if (linked) return updateJob(db, linked.id, draft);
  const job = insertJob(db, userId, draft);
  attachJobToResume(db, resumeId, job.id);
  return job;
}

/** Links the résumé to a job with this posting text, reusing an identical one before creating a row. */
export function attachJobDescription(
  db: AppDb,
  userId: string | null | undefined,
  resumeId: string,
  description: string,
): Job | null {
  const text = description.trim();
  if (!text) return null;
  const job = findJobByDescription(db, text) ?? insertJob(db, userId, { description: text });
  attachJobToResume(db, resumeId, job.id);
  return job;
}

/** A tracked job with the same posting text, ignoring whitespace differences. */
export function findJobByDescription(db: AppDb, description: string): Job | undefined {
  const key = normalizeJobDescription(description);
  return db.collections.job.toArray.find((row) => normalizeJobDescription(row.description) === key);
}

export function unlinkJobFromResumes(db: AppDb, jobId: string) {
  for (const resume of db.collections.resume.toArray) {
    if (resume.jobId !== jobId) continue;
    db.collections.resume.update(resume.id, (row) => {
      row.jobId = null;
      row.updatedAt = nowMs();
    });
  }
}

export function deleteJob(db: AppDb, jobId: string) {
  unlinkJobFromResumes(db, jobId);
  for (const letter of db.collections.coverLetter.toArray) {
    if (letter.jobId !== jobId) continue;
    db.collections.coverLetter.update(letter.id, (row) => {
      row.jobId = null;
      row.updatedAt = nowMs();
    });
  }
  for (const answer of db.collections.applicationAnswer.toArray) {
    if (answer.jobId !== jobId) continue;
    db.collections.applicationAnswer.update(answer.id, (row) => {
      row.jobId = null;
      row.updatedAt = nowMs();
    });
  }
  db.collections.job.delete(jobId);
}

export function linkedJob(resume: Pick<Resume, "jobId">, jobs: ReadonlyArray<Job>): Job | null {
  if (!resume.jobId) return null;
  return jobs.find((row) => row.id === resume.jobId) ?? null;
}

export function jobDescriptionPreview(text: string, max = 240) {
  const flat = text.trim().replace(/\s+/g, " ");
  return flat.length <= max ? flat : `${flat.slice(0, max - 1)}…`;
}

/** Jobs matching `query` in any text field, most recently updated first. */
export function searchJobs<T extends Job>(jobs: ReadonlyArray<T>, query: string): T[] {
  const needle = query.trim().toLowerCase();
  return jobs
    .filter(
      (job) =>
        !needle ||
        [job.company, job.title, job.location, job.url, job.notes, job.description].some((part) =>
          part.toLowerCase().includes(needle),
        ),
    )
    .sort((a, b) => b.updatedAt - a.updatedAt);
}
