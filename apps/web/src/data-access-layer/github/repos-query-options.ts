import { queryKeyPrefixes } from "@/data-access-layer/query-keys";
import { searchGithubRepos } from "@/services/github/github-api";
import type { GithubSearchParams } from "@/services/github/search-query";
import { queryOptions } from "@tanstack/react-query";
import { withGithubToken } from "./github-session";

export type { GithubRepo } from "@/services/github/github-api";
export type GithubRepoFilters = Omit<GithubSearchParams, "minStars"> & {
  minStars?: string | number;
};

const GITHUB_REPOS_QUERY_CACHE_MS = 24 * 60 * 60 * 1000;

export function githubReposQueryOptions(filters: GithubRepoFilters) {
  const minStars = filters.minStars ? Number(filters.minStars) : undefined;
  const params = {
    ...filters,
    minStars: Number.isFinite(minStars) ? minStars : undefined,
  };
  return queryOptions({
    queryKey: [queryKeyPrefixes.githubRepos, "search", params] as const,
    staleTime: GITHUB_REPOS_QUERY_CACHE_MS,
    gcTime: GITHUB_REPOS_QUERY_CACHE_MS,
    /** Null: GitHub is not connected. */
    queryFn: () =>
      withGithubToken({ request: ({ token }) => searchGithubRepos({ token, params }) }),
  });
}
