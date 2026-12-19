/**
 * The words half of `semantic_search`: rows ranked by how many of the query's
 * words they contain. `match` decides which rows count:
 * - "all" (fused with meaning hits): every word must appear. A sentence then
 *   usually matches nothing, so words only speak up for names and keywords;
 *   loose any-word hits pushed good meaning hits down (local-rag-evals
 *   SPEC.md: −8 points on paraphrase queries). Tangerine fuses the same way.
 * - "any" (words are the whole answer: web, or no model): any word counts,
 *   because the query is a sentence, not a filter.
 */
import type { SemanticSearchCollection } from "@repo/isomorphic/agentic/tool-schemas/semantic-search";
import type { DashboardToolContext } from "../tool-context";
import { collectionRows, idOf, rowLabel } from "../local-collection-tools";

/** Words too common to tell rows apart. */
const STOP_WORDS = new Set(
  "a an and are as at be by for from has have i in is it me my of on or that the this to was were where which who with".split(
    " ",
  ),
);

export function queryWords({ query }: { query: string }) {
  return [
    ...new Set(
      query
        .toLowerCase()
        .split(/[^\p{L}\p{N}+#.]+/u)
        .filter((word) => word.length > 1 && !STOP_WORDS.has(word)),
    ),
  ];
}

function rowText({ row }: { row: object }) {
  return Object.entries(row)
    .filter(([key, value]) => typeof value === "string" && key !== "userId" && !key.startsWith("$"))
    .map(([, value]) => String(value))
    .join(" ")
    .toLowerCase();
}

function ownerOf({ row }: { row: object }) {
  return "userId" in row && typeof row.userId === "string" ? row.userId : null;
}

export type KeywordHit = {
  collection: SemanticSearchCollection;
  id: string;
  title: string;
  score: number;
};

export function keywordHits({
  context,
  collections,
  query,
  limit,
  match,
}: {
  context: Pick<DashboardToolContext, "db" | "userId">;
  collections: ReadonlyArray<SemanticSearchCollection>;
  query: string;
  limit: number;
  match: "all" | "any";
}): KeywordHit[] {
  const words = queryWords({ query });
  const needed = match === "all" ? words.length : 1;
  if (words.length === 0) return [];
  const hits: KeywordHit[] = [];
  for (const collection of collections) {
    for (const row of collectionRows(context.db, collection)) {
      const owner = ownerOf({ row });
      if (owner && owner !== context.userId) continue;
      const text = rowText({ row });
      const score = words.filter((word) => text.includes(word)).length;
      if (score < needed) continue;
      hits.push({ collection, id: idOf(row), title: rowLabel({ row, collection }), score });
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}
