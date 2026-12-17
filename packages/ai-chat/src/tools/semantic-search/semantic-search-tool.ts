/**
 * `semantic_search`: one call that finds library rows by meaning (the
 * desktop's local embeddings, through the registered provider) and by words
 * (the page's AppDb), fused into one ranked list. Without a provider or a
 * model it still answers from words and says so in `note`.
 */
import { semanticSearchToolDefinition } from "@repo/isomorphic/agentic/definitions/semantic-search-definitions";
import {
  SEMANTIC_SEARCH_COLLECTIONS,
  type SemanticSearchToolInput,
  type SemanticSearchToolOutput,
} from "@repo/isomorphic/agentic/tool-schemas/semantic-search";
import type { DashboardToolContext } from "../tool-context";
import { fuse } from "./fuse";
import { keywordHits } from "./keyword";
import { getSemanticSearchProvider, type SemanticHit } from "./provider";

const DEFAULT_LIMIT = 10;
/** Each half fetches more than it returns, so fusion has something to rank. */
const OVERFETCH = 3;

type SearchContext = Pick<DashboardToolContext, "db" | "userId">;

async function meaningHits({
  query,
  limit,
}: {
  query: string;
  limit: number;
}): Promise<{ hits: SemanticHit[]; note?: string }> {
  const provider = getSemanticSearchProvider();
  if (!provider)
    return { hits: [], note: "Matched by words only: meaning search runs in the desktop app." };
  if (!(await provider.ready())) {
    return {
      hits: [],
      note: "Matched by words only: no embedding model is set up (Settings → Embeddings).",
    };
  }
  return { hits: await provider.search({ query, limit }) };
}

export async function semanticSearch({
  context,
  input,
}: {
  context: SearchContext;
  input: SemanticSearchToolInput;
}): Promise<SemanticSearchToolOutput> {
  const limit = input.limit ?? DEFAULT_LIMIT;
  const collections = input.collections?.length ? input.collections : SEMANTIC_SEARCH_COLLECTIONS;
  const allowed = new Set<string>(collections);
  const words = keywordHits({ context, collections, query: input.query, limit: limit * OVERFETCH });
  const meaning = await meaningHits({ query: input.query, limit: limit * OVERFETCH });
  const semantic = meaning.hits
    .filter((hit) => allowed.has(hit.collection))
    .map((hit) => ({
      collection: hit.collection,
      id: hit.key,
      title: hit.title,
      detail: hit.subtitle || undefined,
    }));
  return {
    mode: meaning.note ? "keyword" : "hybrid",
    hits: fuse({ words, meaning: semantic, limit }),
    ...(meaning.note ? { note: meaning.note } : {}),
  };
}

export const semanticSearchClientTool = semanticSearchToolDefinition.client(
  (input, ctx: { context: DashboardToolContext }) =>
    semanticSearch({ context: ctx.context, input }),
);
