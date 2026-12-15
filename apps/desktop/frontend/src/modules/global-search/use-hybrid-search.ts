/* The palette's library search. Keyword hits come straight from the local
   AppDb as you type; once typing pauses, Go embeds the query and the semantic
   hits are fused in (hybrid-rank.ts). `refining` is true in between, which is
   what the spinner in the input shows. */
import { useDebouncedValue } from "@/components/hooks/common/use-debounced-value";
import { SEARCH_COLLECTIONS } from "@/components/dashboard-home/search/collections";
import { useLibrarySearch } from "@/components/dashboard-home/search/use-library-search";
import type { SearchHit } from "@/modules/embeddings/embeddings-client";
import {
  embeddingsReadyQueryOptions,
  semanticSearchQueryOptions,
} from "@/modules/embeddings/queries";
import { useQuery } from "@tanstack/react-query";
import { fuseHits, type PaletteHit } from "./hybrid-rank";

/** Wait this long after the last keystroke before embedding the query. */
const SEMANTIC_DEBOUNCE_MS = 250;

function fromSemantic({ hit }: { hit: SearchHit }): PaletteHit {
  return {
    id: `${hit.collection}:${hit.key}`,
    collection: hit.collection,
    group: hit.label,
    title: hit.title,
    subtitle: hit.subtitle || undefined,
    href: hit.route,
    source: "meaning",
  };
}

export function useHybridSearch({ query }: { query: string }) {
  const trimmed = query.trim();
  const terms = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = useLibrarySearch({ terms });
  const keyword = SEARCH_COLLECTIONS.flatMap((config) =>
    (rows[config.key] ?? []).map((row): PaletteHit => ({
      id: `${config.key}:${String(row.id)}`,
      collection: config.key,
      group: config.label,
      title: config.title(row),
      subtitle: config.subtitle?.(row),
      href: config.href?.(row),
      source: "words",
    })),
  );

  const { data: ready = false } = useQuery(embeddingsReadyQueryOptions);
  const { debouncedValue } = useDebouncedValue(trimmed, SEMANTIC_DEBOUNCE_MS);
  const semantic = useQuery(semanticSearchQueryOptions({ query: debouncedValue, ready }));
  // Only fuse an answer to the query on screen: hits for "pyth" must not be
  // mixed into the keyword hits for "python dev".
  const current = ready && debouncedValue === trimmed && semantic.isSuccess;
  const semanticHits = current ? semantic.data.map((hit) => fromSemantic({ hit })) : undefined;
  const refining =
    ready && trimmed.length > 1 && (debouncedValue !== trimmed || semantic.isFetching);

  return {
    hits: fuseHits({ keyword, semantic: semanticHits }),
    refining,
    semanticReady: ready,
  };
}
