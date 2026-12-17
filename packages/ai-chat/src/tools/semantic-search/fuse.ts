/**
 * Reciprocal rank fusion, as in the desktop palette (global-search/
 * hybrid-rank.ts): each list adds 1 / (K + rank) per hit, so a row both
 * lists found rises to the top without comparing their raw scores.
 */
const K = 60;

export type RankedHit = {
  collection: string;
  id: string;
  title: string;
  detail?: string;
  matchedBy: "words" | "meaning" | "both";
};

export function fuse({
  words,
  meaning,
  limit,
}: {
  words: ReadonlyArray<Omit<RankedHit, "matchedBy">>;
  meaning: ReadonlyArray<Omit<RankedHit, "matchedBy">>;
  limit: number;
}): RankedHit[] {
  const scored = new Map<string, { hit: RankedHit; score: number }>();
  const add = ({
    hits,
    source,
  }: {
    hits: ReadonlyArray<Omit<RankedHit, "matchedBy">>;
    source: "words" | "meaning";
  }) => {
    hits.forEach((hit, rank) => {
      const key = `${hit.collection}:${hit.id}`;
      const score = 1 / (K + rank + 1);
      const existing = scored.get(key);
      if (existing) {
        existing.score += score;
        existing.hit = {
          ...existing.hit,
          detail: existing.hit.detail ?? hit.detail,
          matchedBy: "both",
        };
        return;
      }
      scored.set(key, { hit: { ...hit, matchedBy: source }, score });
    });
  };
  add({ hits: meaning, source: "meaning" });
  add({ hits: words, source: "words" });
  return [...scored.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.hit);
}
