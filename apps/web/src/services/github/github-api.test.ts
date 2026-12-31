import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { GithubTokenRejectedError, searchGithubRepos } from "./github-api";
import { buildGithubSearchQuery } from "./search-query";
import { githubTokenStore } from "./token-store";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GitHub search query", () => {
  it("stays within the user's own repositories and applies every filter", () => {
    expect(
      buildGithubSearchQuery({
        login: "ann",
        params: {
          query: " portfolio ",
          language: "Jupyter Notebook",
          topic: "cv",
          minStars: 5,
          fork: "fork",
          archived: "active",
        },
      }),
    ).toBe(
      'user:ann portfolio language:"Jupyter Notebook" topic:cv stars:>=5 fork:only archived:false',
    );
    expect(buildGithubSearchQuery({ login: "ann", params: {} })).toBe("user:ann");
  });
});

describe("GitHub API", () => {
  it("sends the token to api.github.com only", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const body = new Request(input).url.endsWith("/user")
        ? { login: "ann" }
        : { items: [], total_count: 0, incomplete_results: false };
      return new Response(JSON.stringify(body));
    });
    await expect(searchGithubRepos({ token: "t", params: {} })).resolves.toEqual({
      repos: [],
      totalCount: 0,
      incompleteResults: false,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const [url, init] of fetchMock.mock.calls) {
      expect(new URL(new Request(url).url).origin).toBe("https://api.github.com");
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer t");
    }
  });

  it("reports a revoked token as such", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 401 }));
    await expect(searchGithubRepos({ token: "t", params: {} })).rejects.toBeInstanceOf(
      GithubTokenRejectedError,
    );
  });
});

describe("GitHub token store", () => {
  it("never hands one user's token to another", () => {
    const stored = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
      removeItem: (key: string) => stored.delete(key),
    });
    githubTokenStore.save({ userId: "ann", token: "t" });
    expect(githubTokenStore.read({ userId: "ann" })).toBe("t");
    expect(githubTokenStore.read({ userId: "ben" })).toBeNull();
    githubTokenStore.clear();
    expect(githubTokenStore.read({ userId: "ann" })).toBeNull();
  });
});
