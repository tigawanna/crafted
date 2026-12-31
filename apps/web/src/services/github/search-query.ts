export type GithubSearchParams = {
  query?: string;
  language?: string;
  topic?: string;
  minStars?: number;
  fork?: "source" | "all" | "fork";
  archived?: "any" | "active" | "archived";
  sort?: "updated" | "stars" | "forks" | "help-wanted-issues" | "best-match";
  order?: "desc" | "asc";
};

function quoteSearchValue({ value }: { value: string }) {
  if (!/\s/.test(value)) return value;
  return `"${value.replaceAll('"', '\\"')}"`;
}

/** GitHub's search syntax, always limited to the user's own repositories. */
export function buildGithubSearchQuery({
  login,
  params,
}: {
  login: string;
  params: GithubSearchParams;
}) {
  const parts = [`user:${login}`];
  const query = params.query?.trim();
  const language = params.language?.trim();
  const topic = params.topic?.trim();
  if (query) parts.push(query);
  if (language) parts.push(`language:${quoteSearchValue({ value: language })}`);
  if (topic) parts.push(`topic:${quoteSearchValue({ value: topic })}`);
  if (params.minStars && params.minStars > 0) parts.push(`stars:>=${params.minStars}`);
  if (params.fork === "all") parts.push("fork:true");
  if (params.fork === "fork") parts.push("fork:only");
  if (params.archived === "active") parts.push("archived:false");
  if (params.archived === "archived") parts.push("archived:true");
  return parts.join(" ");
}
