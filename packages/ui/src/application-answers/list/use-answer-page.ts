/* Live queries behind the application-answers list: one page, its total, and the jobs it links to. */
import { useAppDb } from "@repo/app-db/react";
import type { ApplicationAnswer, Job } from "@repo/app-db/schemas";
import {
  ADMIN_LIST_PER_PAGE,
  listOffset,
  listOrderByRef,
  listSortDirection,
  orIlike,
  totalPagesFromCount,
  writtenForResumes,
} from "@repo/app-db/query/list-query";
import type { InitialQueryBuilder } from "@tanstack/db";
import { count, eq, useLiveQuery } from "@tanstack/react-db";

export type AnswerPageInput = {
  q: string;
  page: number;
  jobId: string | undefined;
  sortBy: string | undefined;
  sortDirection: string | undefined;
  resumeFilter: { active: boolean; resumeIds: string[]; jobIds: string[] };
};

/**
 * One job's answers read best in form order; everything else newest first.
 * "By job" is the `jobId` filter plus this default, not a separate layout.
 */
export function answerDefaultSort({ jobId }: { jobId: string | undefined }) {
  return jobId
    ? ({ sortBy: "sortOrder", direction: "asc" } as const)
    : ({ sortBy: "updatedAt", direction: "desc" } as const);
}

export function useAnswerPage({
  q,
  page,
  jobId,
  sortBy,
  sortDirection,
  resumeFilter,
}: AnswerPageInput) {
  const db = useAppDb();
  const keyword = q.trim();
  const offset = listOffset(page);
  const fallback = answerDefaultSort({ jobId });
  const sortDir = listSortDirection(sortDirection, fallback.direction);
  const { active, resumeIds, jobIds } = resumeFilter;
  const scopeKey = active ? `${resumeIds.join(",")}|${jobIds.join(",")}` : "";

  // The same filters feed the page and its count, so the two always agree.
  function filtered(query: InitialQueryBuilder) {
    let base = query.from({ row: db.collections.applicationAnswer });
    if (jobId) base = base.where(({ row }) => eq(row.jobId, jobId));
    if (active) {
      base = base.where(({ row }) => writtenForResumes(row.resumeId, row.jobId, resumeIds, jobIds));
    }
    return keyword ? base.where(({ row }) => orIlike(keyword, row.question, row.answer)) : base;
  }

  const { data: rows, isLoading } = useLiveQuery(
    (query) =>
      filtered(query)
        .orderBy(({ row }) => listOrderByRef(row, sortBy, fallback.sortBy), sortDir)
        .orderBy(({ row }) => row.createdAt, "asc")
        .limit(ADMIN_LIST_PER_PAGE)
        .offset(offset),
    [keyword, offset, jobId, sortBy, sortDir, scopeKey],
  );
  const { data: totals } = useLiveQuery(
    (query) => filtered(query).select(({ row }) => ({ total: count(row.id) })),
    [keyword, jobId, scopeKey],
  );
  const { data: jobs } = useLiveQuery((query) => query.from({ job: db.collections.job }), []);
  // Every answer of the filtered job, in form order, for "Copy all".
  const { data: jobRows } = useLiveQuery(
    (query) => {
      const all = query.from({ row: db.collections.applicationAnswer });
      return all
        .where(({ row }) => eq(row.jobId, jobId ?? "\u0000"))
        .orderBy(({ row }) => row.sortOrder, "asc")
        .orderBy(({ row }) => row.createdAt, "asc");
    },
    [jobId],
  );

  const jobById = new Map<string, Job>((jobs ?? []).map((job) => [job.id, job]));
  const total = totals?.[0]?.total ?? 0;
  return {
    rows: (rows ?? []) satisfies ApplicationAnswer[],
    isLoading,
    total,
    totalPages: totalPagesFromCount(total),
    offset,
    jobById,
    jobRows: jobRows ?? [],
    hasSearch: keyword.length > 0 || active,
    /** One job's form, in form order: rows can show their Q-number. */
    formOrder: Boolean(jobId) && (sortBy ?? fallback.sortBy) === "sortOrder",
  };
}
