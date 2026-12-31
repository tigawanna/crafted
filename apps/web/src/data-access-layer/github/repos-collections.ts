import { tanstackDBPersistence } from "@repo/libs/tanstack/db/browser-presistor";
import { getTanstackQueryContext } from "@repo/libs/tanstack/query/query-provider";
import { listGithubRepos } from "@/services/github/github-api";
import { persistedCollectionOptions } from "@tanstack/browser-db-sqlite-persistence";
import { createCollection } from "@tanstack/db";
import { queryCollectionOptions, type QueryCollectionUtils } from "@tanstack/query-db-collection";
import { redirect } from "@tanstack/react-router";
import { queryKeyPrefixes } from "../query-keys";
import type { GithubRepo } from "./repos-query-options";
import { githubAuthRedirect } from "./auth";
import { withGithubToken } from "./github-session";

export const githubReposCollection = createCollection(
  persistedCollectionOptions<
    GithubRepo,
    number,
    never,
    QueryCollectionUtils<GithubRepo, number, GithubRepo, unknown>
  >({
    persistence: tanstackDBPersistence,
    schemaVersion: 1,
    ...queryCollectionOptions({
      queryKey: [queryKeyPrefixes.github, "repos"] as const,
      queryFn: async () => {
        const repos = await withGithubToken({ request: listGithubRepos });
        if (!repos) throw redirect(githubAuthRedirect);
        return repos;
      },
      getKey: (item) => item.id,
      queryClient: getTanstackQueryContext().queryClient,
      staleTime: 60 * 60 * 1000,
      gcTime: 24 * 60 * 60 * 1000,
    }),
  }),
);
