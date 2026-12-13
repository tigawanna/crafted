/* Live queries behind the assistant-skills list: one sorted page and its total. */
import { useAppDb } from "@repo/app-db/react";
import {
  ADMIN_LIST_PER_PAGE,
  listOffset,
  listOrderByRef,
  listSortDirection,
  orIlike,
  totalPagesFromCount,
} from "@repo/app-db/query/list-query";
import type { InitialQueryBuilder } from "@tanstack/db";
import { count, useLiveQuery } from "@tanstack/react-db";

/** Skills read best alphabetically; the sort menu offers dates too. */
export const SKILL_DEFAULT_SORT = { sortBy: "name", direction: "asc" } as const;

export function useSkillPage({
  q,
  page,
  sortBy,
  sortDirection,
}: {
  q: string;
  page: number;
  sortBy: string | undefined;
  sortDirection: string | undefined;
}) {
  const db = useAppDb();
  const keyword = q.trim();
  const offset = listOffset(page);
  const sortDir = listSortDirection(sortDirection, SKILL_DEFAULT_SORT.direction);

  function filtered(query: InitialQueryBuilder) {
    const base = query.from({ skill: db.collections.assistantSkill });
    return keyword ? base.where(({ skill }) => orIlike(keyword, skill.name, skill.body)) : base;
  }

  const { data: skills, isLoading } = useLiveQuery(
    (query) =>
      filtered(query)
        .orderBy(({ skill }) => listOrderByRef(skill, sortBy, SKILL_DEFAULT_SORT.sortBy), sortDir)
        .orderBy(({ skill }) => skill.id, "asc")
        .limit(ADMIN_LIST_PER_PAGE)
        .offset(offset),
    [keyword, offset, sortBy, sortDir],
  );
  const { data: totals } = useLiveQuery(
    (query) => filtered(query).select(({ skill }) => ({ total: count(skill.id) })),
    [keyword],
  );

  const total = totals?.[0]?.total ?? 0;
  return {
    skills: skills ?? [],
    isLoading,
    totalPages: totalPagesFromCount(total),
    hasSearch: keyword.length > 0,
  };
}
