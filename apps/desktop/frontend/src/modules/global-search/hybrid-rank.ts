/* Blends keyword hits (instant, exact words) with semantic hits (a beat later,
   closest in meaning) into one ranked list, using reciprocal rank fusion: each
   list contributes 1 / (K + rank) per hit, so a row both lists like rises to
   the top, and neither list's raw scores have to be comparable. */

export type SearchSource = "words" | "meaning" | "both";

export type PaletteHit = {
  /** collection:key, the same in both lists, so they can be merged. */
  id: string;
  collection: string;
  /** The collection's display name ("Jobs"). */
  group: string;
  title: string;
  subtitle?: string;
  href?: string;
  source: SearchSource;
};

/** The usual RRF constant: it damps the gap between rank 1 and rank 2. */
const K = 60;

export function fuseHits({
  keyword,
  semantic,
  limit = 30,
}: {
  keyword: PaletteHit[];
  semantic: PaletteHit[] | undefined;
  limit?: number;
}): PaletteHit[] {
  // No semantic answer yet (or no model): the keyword order stands.
  if (!semantic) return keyword.slice(0, limit);
  const fused = new Map<string, { hit: PaletteHit; score: number }>();
  const add = ({ hits, source }: { hits: PaletteHit[]; source: SearchSource }) => {
    hits.forEach((hit, rank) => {
      const score = 1 / (K + rank + 1);
      const existing = fused.get(hit.id);
      if (existing) {
        existing.score += score;
        existing.hit = { ...existing.hit, source: "both" };
        return;
      }
      fused.set(hit.id, { hit: { ...hit, source }, score });
    });
  };
  add({ hits: semantic, source: "meaning" });
  add({ hits: keyword, source: "words" });
  return [...fused.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.hit);
}
