import { useAppDb } from "@repo/app-db/react";
import type { LayoutEntityKey } from "@repo/isomorphic/resume/layout";
import type { TRouteID } from "@repo/libs/tanstack/router/router-types";
import { inArray, useLiveQuery } from "@tanstack/react-db";
import { getRouteApi } from "@tanstack/react-router";
import { resumesJobIds, resumesLibraryIds } from "@repo/app-db/query/resume-filter";

/**
 * The `resumeIds` search param of a list route: the picked résumés, plus what
 * the list needs to scope its live queries to them.
 */
export function useResumeFilter(routeID: TRouteID) {
  const db = useAppDb();
  const routeApi = getRouteApi(routeID);
  const search = routeApi.useSearch();
  const navigate = routeApi.useNavigate();
  const resumeIds: string[] =
    "resumeIds" in search && Array.isArray(search.resumeIds)
      ? search.resumeIds.filter((id: unknown): id is string => typeof id === "string")
      : [];
  const active = resumeIds.length > 0;

  const { data, isLoading } = useLiveQuery(
    (query) =>
      query
        .from({ resume: db.collections.resume })
        .where(({ resume }) => inArray(resume.id, resumeIds)),
    [resumeIds.join(",")],
  );
  const resumes = data ?? [];

  function setResumeIds(next: ReadonlyArray<string>) {
    void navigate({
      to: ".",
      search: (prev: Record<string, unknown>) => ({
        ...prev,
        resumeIds: next.length > 0 ? [...next] : undefined,
        page: undefined,
      }),
      replace: true,
    });
  }

  /** Picking puts the résumé first; picking it again removes it. */
  function toggle(resumeId: string) {
    setResumeIds(
      resumeIds.includes(resumeId)
        ? resumeIds.filter((id) => id !== resumeId)
        : [resumeId, ...resumeIds],
    );
  }

  /** Clears the keyword and the résumés in one navigation. */
  function clearAll() {
    void navigate({
      to: ".",
      search: (prev: Record<string, unknown>) => ({
        ...prev,
        q: undefined,
        resumeIds: undefined,
        page: undefined,
      }),
      replace: true,
    });
  }

  return {
    resumeIds,
    active,
    /** Picked résumés that still exist, in no particular order. */
    resumes,
    isLoading,
    /** `undefined` while no résumé is picked, so the list stays unscoped. */
    libraryIds: (key: LayoutEntityKey) => (active ? resumesLibraryIds(resumes, key) : undefined),
    jobIds: resumesJobIds(resumes),
    setResumeIds,
    toggle,
    clearAll,
  };
}
