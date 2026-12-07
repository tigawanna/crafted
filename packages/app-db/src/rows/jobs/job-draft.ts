/* Job draft shape and the normalisation that turns a draft into row fields. */
import type { JobStatus } from "../../schemas";
import { joinSearchable, nowMs } from "../row-helpers";
import { quotePayRate } from "./pay-quote";

/** Only the posting text is required; every other field may be filled in later. */
export type JobDraft = {
  description: string;
  company?: string;
  title?: string;
  url?: string;
  location?: string;
  payRate?: string;
  /** Set only when the user overrides the quote. Omitted values are derived from `payRate`. */
  hourlyMinCents?: number | null;
  hourlyMaxCents?: number | null;
  status?: JobStatus;
  notes?: string;
  appliedAt?: number | null;
};

export function jobSearchableText(draft: {
  company: string;
  title: string;
  description: string;
  location: string;
  payRate: string;
  url: string;
  notes: string;
}) {
  return joinSearchable(
    draft.company,
    draft.title,
    draft.location,
    draft.payRate,
    draft.url,
    draft.notes,
    draft.description,
  );
}

export function payFields(
  draft: Pick<JobDraft, "payRate" | "hourlyMinCents" | "hourlyMaxCents">,
  description: string,
  existing: {
    payRate: string;
    hourlyMinCents: number | null;
    hourlyMaxCents: number | null;
    payBasis: string | null;
  },
) {
  const payRate =
    draft.payRate !== undefined
      ? draft.payRate.trim()
      : existing.payRate || quotePayRate(description).source;
  const quote = quotePayRate(payRate ? `${payRate}\n${description}` : description);
  const overridden = draft.hourlyMinCents !== undefined || draft.hourlyMaxCents !== undefined;
  if (
    overridden &&
    (draft.hourlyMinCents ?? null) === quote.hourlyMinCents &&
    (draft.hourlyMaxCents ?? null) === quote.hourlyMaxCents
  ) {
    return {
      payRate: payRate || quote.source,
      hourlyMinCents: quote.hourlyMinCents,
      hourlyMaxCents: quote.hourlyMaxCents,
      payBasis: quote.basis || null,
    };
  }
  if (overridden) {
    return {
      payRate,
      hourlyMinCents: draft.hourlyMinCents ?? null,
      hourlyMaxCents: draft.hourlyMaxCents ?? null,
      payBasis: payRate ? `Hourly USD adjusted manually. Source text: "${payRate}".` : null,
    };
  }
  if (draft.payRate === undefined && existing.payRate) {
    return {
      payRate: existing.payRate,
      hourlyMinCents: existing.hourlyMinCents,
      hourlyMaxCents: existing.hourlyMaxCents,
      payBasis: existing.payBasis,
    };
  }
  return {
    payRate: payRate || quote.source,
    hourlyMinCents: quote.hourlyMinCents,
    hourlyMaxCents: quote.hourlyMaxCents,
    payBasis: quote.basis || null,
  };
}

export function normalizeDraft(
  draft: JobDraft,
  existing: {
    payRate: string;
    hourlyMinCents: number | null;
    hourlyMaxCents: number | null;
    payBasis: string | null;
  } = { payRate: "", hourlyMinCents: null, hourlyMaxCents: null, payBasis: null },
) {
  const company = draft.company?.trim() ?? "";
  const description = draft.description.trim();
  const title = draft.title?.trim() ?? "";
  const url = draft.url?.trim() ?? "";
  const location = draft.location?.trim() ?? "";
  const pay = payFields(draft, description, existing);
  const notes = draft.notes?.trim() ?? "";
  const status = draft.status ?? "saved";
  let appliedAt = draft.appliedAt ?? null;
  if (draft.appliedAt === undefined) {
    const marksApplied = status === "applied" || status === "interviewing" || status === "offer";
    appliedAt = marksApplied ? nowMs() : null;
  }
  return { company, description, title, url, location, ...pay, notes, status, appliedAt };
}
