import { z } from "zod";
import { buildGithubSearchQuery, type GithubSearchParams } from "./search-query";

const GITHUB_API = "https://api.github.com";

export const githubRepoSchema = z.object({
  id: z.number(),
  name: z.string(),
  full_name: z.string(),
  private: z.boolean(),
  html_url: z.string(),
  description: z.string().nullable(),
  fork: z.boolean(),
  homepage: z.string().nullable(),
  language: z.string().nullable(),
  stargazers_count: z.number(),
  forks_count: z.number(),
  created_at: z.string(),
  updated_at: z.string(),
  visibility: z.string(),
  topics: z.array(z.string()),
});
export type GithubRepo = z.infer<typeof githubRepoSchema>;

const userSchema = z.object({ login: z.string() });
const searchSchema = z.object({
  items: z.array(githubRepoSchema),
  total_count: z.number(),
  incomplete_results: z.boolean(),
});

/** GitHub no longer accepts the token: revoked, or removed by the user. */
export class GithubTokenRejectedError extends Error {
  constructor() {
    super("GitHub access was removed. Connect GitHub again.");
    this.name = "GithubTokenRejectedError";
  }
}

export async function listGithubRepos({ token }: { token: string }) {
  return getJson({
    token,
    path: "/user/repos?per_page=100&sort=updated&direction=desc",
    schema: z.array(githubRepoSchema),
  });
}

export async function searchGithubRepos({
  token,
  params,
}: {
  token: string;
  params: GithubSearchParams;
}) {
  const { login } = await getJson({ token, path: "/user", schema: userSchema });
  const search = new URLSearchParams({
    q: buildGithubSearchQuery({ login, params }),
    per_page: "100",
    order: params.order ?? "desc",
  });
  const sort = params.sort ?? "updated";
  if (sort !== "best-match") search.set("sort", sort);
  const result = await getJson({
    token,
    path: `/search/repositories?${search}`,
    schema: searchSchema,
  });
  return {
    repos: result.items,
    totalCount: result.total_count,
    incompleteResults: result.incomplete_results,
  };
}

async function getJson<T>({
  token,
  path,
  schema,
}: {
  token: string;
  path: string;
  schema: z.ZodType<T>;
}): Promise<T> {
  const response = await fetch(`${GITHUB_API}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  if (response.status === 401) throw new GithubTokenRejectedError();
  if (response.status === 403 || response.status === 429) {
    throw new Error("GitHub is limiting requests. Try again in a minute.");
  }
  if (!response.ok) throw new Error(`GitHub request failed (${response.status})`);
  return schema.parse(await response.json());
}
