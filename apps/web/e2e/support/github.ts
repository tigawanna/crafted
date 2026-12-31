import type { Page } from "@playwright/test";
import { z } from "zod";

const TOKEN = "playwright-github-token";

type Repo = {
  id: number;
  name: string;
  full_name: string;
  html_url: string;
  homepage: string;
  description: string;
  private: boolean;
  fork: boolean;
  archived: boolean;
  language: string;
  stargazers_count: number;
  forks_count: number;
  created_at: string;
  visibility: string;
  topics: string[];
  updated_at: string;
};

const repos: Repo[] = [
  {
    id: 101,
    name: "agentic-json-resume",
    full_name: "playwright-user/agentic-json-resume",
    html_url: "https://github.com/playwright-user/agentic-json-resume",
    homepage: "https://agentic-json-resume.example.com",
    description: "Resume automation workspace with structured JSON exports.",
    private: false,
    fork: false,
    archived: false,
    language: "TypeScript",
    stargazers_count: 42,
    forks_count: 5,
    created_at: "2025-01-01T00:00:00Z",
    visibility: "public",
    topics: ["resume", "react", "typescript"],
    updated_at: "2026-05-20T12:00:00Z",
  },
  {
    id: 102,
    name: "legacy-portfolio",
    full_name: "playwright-user/legacy-portfolio",
    html_url: "https://github.com/playwright-user/legacy-portfolio",
    homepage: "https://legacy-portfolio.example.com",
    description: "Archived portfolio experiment kept for historical reference.",
    private: false,
    fork: false,
    archived: true,
    language: "JavaScript",
    stargazers_count: 7,
    forks_count: 1,
    created_at: "2024-01-01T00:00:00Z",
    visibility: "public",
    topics: ["portfolio", "archive"],
    updated_at: "2025-10-10T12:00:00Z",
  },
  {
    id: 103,
    name: "forked-template",
    full_name: "playwright-user/forked-template",
    html_url: "https://github.com/playwright-user/forked-template",
    homepage: "",
    description: "Forked template used to verify repository filters.",
    private: false,
    fork: true,
    archived: false,
    language: "TypeScript",
    stargazers_count: 3,
    forks_count: 0,
    created_at: "2025-06-01T00:00:00Z",
    visibility: "public",
    topics: ["template"],
    updated_at: "2026-01-15T12:00:00Z",
  },
];

function searchRepos({ url }: { url: URL }) {
  const q = (url.searchParams.get("q") ?? "").toLowerCase();
  const sort = url.searchParams.get("sort");
  const order = url.searchParams.get("order") ?? "desc";

  let filtered = repos.slice();

  if (q.includes("archived:false")) {
    filtered = filtered.filter((repo) => !repo.archived);
  } else if (q.includes("archived:true")) {
    filtered = filtered.filter((repo) => repo.archived);
  }

  if (!q.includes("fork:true") && !q.includes("fork:only")) {
    filtered = filtered.filter((repo) => !repo.fork);
  } else if (q.includes("fork:only")) {
    filtered = filtered.filter((repo) => repo.fork);
  }

  const language = /language:("[^"]+"|\S+)/i.exec(q)?.[1]?.replaceAll('"', "");
  if (language) {
    filtered = filtered.filter((repo) => repo.language.toLowerCase() === language);
  }

  const topic = /topic:("[^"]+"|\S+)/i.exec(q)?.[1]?.replaceAll('"', "");
  if (topic) {
    filtered = filtered.filter((repo) => repo.topics.includes(topic));
  }

  const minStars = /stars:>=(\d+)/i.exec(q)?.[1];
  if (minStars) {
    filtered = filtered.filter((repo) => repo.stargazers_count >= Number(minStars));
  }

  const freeText = q
    .replace(/\buser:\S+/g, "")
    .replace(/\blanguage:("[^"]+"|\S+)/g, "")
    .replace(/\btopic:("[^"]+"|\S+)/g, "")
    .replace(/\bstars:>=\d+/g, "")
    .replace(/\bfork:(true|only)\b/g, "")
    .replace(/\barchived:(true|false)\b/g, "")
    .trim();

  if (freeText) {
    filtered = filtered.filter((repo) => {
      const searchable = [repo.name, repo.full_name, repo.description, ...repo.topics]
        .join(" ")
        .toLowerCase();
      return searchable.includes(freeText);
    });
  }

  if (sort === "stars") {
    filtered.sort((a, b) => a.stargazers_count - b.stargazers_count);
    if (order !== "asc") filtered.reverse();
  } else {
    filtered.sort((a, b) => a.updated_at.localeCompare(b.updated_at));
    if (order !== "asc") filtered.reverse();
  }

  return {
    total_count: filtered.length,
    incomplete_results: false,
    items: filtered,
  };
}

/** Answers the page's calls to api.github.com, so tests never reach GitHub. */
export async function mockGitHub(page: Page) {
  await page.route("https://api.github.com/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "OPTIONS") return route.fallback();
    if (request.headers().authorization !== `Bearer ${TOKEN}`) {
      return route.fulfill({ status: 401, json: { message: "Bad credentials" } });
    }
    if (url.pathname === "/user") return route.fulfill({ json: { login: "playwright-user" } });
    if (url.pathname === "/search/repositories") {
      return route.fulfill({ json: searchRepos({ url }) });
    }
    return route.fulfill({ status: 404, json: { message: `Not mocked: ${url.pathname}` } });
  });
}

/**
 * Leaves this browser as it is after connecting GitHub: the app keeps the token
 * in local storage next to the Firebase user id. GitHub's own sign-in window
 * cannot be driven from a test.
 */
export async function connectGitHub(page: Page, { idToken }: { idToken: string }) {
  const claims: unknown = JSON.parse(
    Buffer.from(idToken.split(".")[1] ?? "", "base64url").toString("utf8"),
  );
  const { user_id: userId } = z.object({ user_id: z.string() }).parse(claims);
  await page.evaluate(
    (value) => localStorage.setItem("cravfted:github-token", JSON.stringify(value)),
    { userId, token: TOKEN },
  );
}
