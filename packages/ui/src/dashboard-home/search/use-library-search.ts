/* Live queries behind the dashboard search: one per collection, every term must match some field.
   Ported from web's route-local search so desktop gets the same behaviour over its own AppDb. */
import { orIlike } from "@repo/app-db/query/list-query";
import { useAppDb } from "@repo/app-db/react";
import { useLiveQuery } from "@tanstack/react-db";
import type { SearchCollectionKey, SearchRow } from "./collections";

const HIT_LIMIT = 8;

export function useLibrarySearch({ terms }: { terms: string[] }) {
  const db = useAppDb();
  const deps = [terms.join(" ")];
  const empty = terms.length === 0;

  // Each query starts from its collection, then ANDs one case-insensitive
  // OR-across-fields predicate per term. With no terms it returns nothing.
  const { data: resume } = useLiveQuery((q) => {
    let qb = q.from({ row: db.collections.resume });
    for (const term of terms) {
      qb = qb.where(({ row }) =>
        orIlike(term, row.name, row.fullName, row.headline, row.description, row.searchableText),
      );
    }
    return qb.orderBy(({ row }) => row.id).limit(empty ? 0 : HIT_LIMIT);
  }, deps);

  const { data: job } = useLiveQuery((q) => {
    let qb = q.from({ row: db.collections.job });
    for (const term of terms) {
      qb = qb.where(({ row }) =>
        orIlike(
          term,
          row.company,
          row.title,
          row.description,
          row.notes,
          row.location,
          row.searchableText,
        ),
      );
    }
    return qb.orderBy(({ row }) => row.id).limit(empty ? 0 : HIT_LIMIT);
  }, deps);

  const { data: resumeExperience } = useLiveQuery((q) => {
    let qb = q.from({ row: db.collections.resumeExperience });
    for (const term of terms) {
      qb = qb.where(({ row }) =>
        orIlike(term, row.company, row.role, row.location, row.searchableText),
      );
    }
    return qb.orderBy(({ row }) => row.id).limit(empty ? 0 : HIT_LIMIT);
  }, deps);

  const { data: resumeExperienceBullet } = useLiveQuery((q) => {
    let qb = q.from({ row: db.collections.resumeExperienceBullet });
    for (const term of terms) {
      qb = qb.where(({ row }) => orIlike(term, row.text, row.searchableText));
    }
    return qb.orderBy(({ row }) => row.id).limit(empty ? 0 : HIT_LIMIT);
  }, deps);

  const { data: resumeProject } = useLiveQuery((q) => {
    let qb = q.from({ row: db.collections.resumeProject });
    for (const term of terms) {
      qb = qb.where(({ row }) => orIlike(term, row.name, row.description, row.searchableText));
    }
    return qb.orderBy(({ row }) => row.id).limit(empty ? 0 : HIT_LIMIT);
  }, deps);

  const { data: resumeEducation } = useLiveQuery((q) => {
    let qb = q.from({ row: db.collections.resumeEducation });
    for (const term of terms) {
      qb = qb.where(({ row }) =>
        orIlike(term, row.school, row.degree, row.field, row.searchableText),
      );
    }
    return qb.orderBy(({ row }) => row.id).limit(empty ? 0 : HIT_LIMIT);
  }, deps);

  const { data: resumeSkillGroup } = useLiveQuery((q) => {
    let qb = q.from({ row: db.collections.resumeSkillGroup });
    for (const term of terms) {
      qb = qb.where(({ row }) => orIlike(term, row.name, row.searchableText));
    }
    return qb.orderBy(({ row }) => row.id).limit(empty ? 0 : HIT_LIMIT);
  }, deps);

  const { data: resumeSummary } = useLiveQuery((q) => {
    let qb = q.from({ row: db.collections.resumeSummary });
    for (const term of terms) {
      qb = qb.where(({ row }) => orIlike(term, row.text, row.searchableText));
    }
    return qb.orderBy(({ row }) => row.id).limit(empty ? 0 : HIT_LIMIT);
  }, deps);

  const { data: savedProject } = useLiveQuery((q) => {
    let qb = q.from({ row: db.collections.savedProject });
    for (const term of terms) {
      qb = qb.where(({ row }) => orIlike(term, row.name, row.description, row.searchableText));
    }
    return qb.orderBy(({ row }) => row.id).limit(empty ? 0 : HIT_LIMIT);
  }, deps);

  const { data: coverLetter } = useLiveQuery((q) => {
    let qb = q.from({ row: db.collections.coverLetter });
    for (const term of terms) {
      qb = qb.where(({ row }) => orIlike(term, row.title, row.body, row.searchableText));
    }
    return qb.orderBy(({ row }) => row.id).limit(empty ? 0 : HIT_LIMIT);
  }, deps);

  const { data: applicationAnswer } = useLiveQuery((q) => {
    let qb = q.from({ row: db.collections.applicationAnswer });
    for (const term of terms) {
      qb = qb.where(({ row }) => orIlike(term, row.question, row.answer, row.searchableText));
    }
    return qb.orderBy(({ row }) => row.id).limit(empty ? 0 : HIT_LIMIT);
  }, deps);

  const rows: Record<SearchCollectionKey, SearchRow[] | undefined> = {
    resume,
    job,
    resumeExperience,
    resumeExperienceBullet,
    resumeProject,
    resumeEducation,
    resumeSkillGroup,
    resumeSummary,
    savedProject,
    coverLetter,
    applicationAnswer,
  };
  return rows;
}
