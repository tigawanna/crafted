/* CRUD helpers and status labels for saved-job rows. */
import type { AppDb } from "../../collections/types";
import type { Job, JobStatus } from "../../schemas";
import { jobStatusSchema } from "../../schemas";
import { libraryRowBase, nowMs } from "../row-helpers";
import { jobSearchableText, normalizeDraft, type JobDraft } from "./job-draft";

export type { JobDraft } from "./job-draft";

export { jobListLabel } from "@repo/isomorphic/agentic/job-view";

export const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  saved: "Saved",
  applied: "Applied",
  interviewing: "Interviewing",
  offer: "Offer",
  rejected: "Rejected",
  archived: "Archived",
};

export const JOB_STATUS_OPTIONS = jobStatusSchema.options.map((value) => ({
  value,
  label: JOB_STATUS_LABELS[value],
}));
export function insertJob(db: AppDb, userId: string | null | undefined, draft: JobDraft): Job {
  const value = normalizeDraft(draft);
  if (!value.description) {
    throw new Error("Job description is required.");
  }
  const base = libraryRowBase(userId);
  const row: Job = {
    id: base.id,
    userId: userId ?? null,
    company: value.company,
    title: value.title,
    description: value.description,
    url: value.url,
    location: value.location,
    payRate: value.payRate,
    hourlyMinCents: value.hourlyMinCents,
    hourlyMaxCents: value.hourlyMaxCents,
    payBasis: value.payBasis,
    status: value.status,
    notes: value.notes,
    appliedAt: value.appliedAt,
    searchableText: jobSearchableText(value),
    embedding: null,
    embeddingModel: null,
    createdAt: base.createdAt,
    updatedAt: base.updatedAt,
  };
  db.collections.job.insert(row);
  return row;
}

/** Fields left out of `draft` keep their current value. */
export function updateJob(db: AppDb, jobId: string, draft: Partial<JobDraft>): Job {
  const existing = db.collections.job.get(jobId);
  if (!existing) {
    throw new Error(`Job ${jobId} was not found.`);
  }
  const value = normalizeDraft(
    {
      company: draft.company ?? existing.company,
      description: draft.description ?? existing.description,
      title: draft.title ?? existing.title,
      url: draft.url ?? existing.url,
      location: draft.location ?? existing.location,
      payRate: draft.payRate,
      hourlyMinCents: draft.hourlyMinCents,
      hourlyMaxCents: draft.hourlyMaxCents,
      status: draft.status ?? existing.status,
      notes: draft.notes ?? existing.notes,
      appliedAt: draft.appliedAt === undefined ? existing.appliedAt : draft.appliedAt,
    },
    existing,
  );
  if (!value.description) {
    throw new Error("Job description is required.");
  }
  db.collections.job.update(jobId, (row) => {
    row.company = value.company;
    row.title = value.title;
    row.description = value.description;
    row.url = value.url;
    row.location = value.location;
    row.payRate = value.payRate;
    row.hourlyMinCents = value.hourlyMinCents;
    row.hourlyMaxCents = value.hourlyMaxCents;
    row.payBasis = value.payBasis;
    row.status = value.status;
    row.notes = value.notes;
    row.appliedAt = value.appliedAt;
    row.searchableText = jobSearchableText(value);
    row.updatedAt = nowMs();
  });
  const updated = db.collections.job.get(jobId);
  if (!updated) {
    throw new Error(`Job ${jobId} was not found after update.`);
  }
  return updated;
}

/**
 * Résumés saved before jobs were tracked separately kept the posting on the row
 * as `jobDescription`. Stored rows keep it until the résumé is linked or
 * unlinked (which blanks it), so it can be moved into a job.
 */

export * from "./job-links";
export * from "./job-import";
