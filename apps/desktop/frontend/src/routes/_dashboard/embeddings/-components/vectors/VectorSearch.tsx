/* Search the stored vectors in plain language: Go embeds the query on this
   device and ranks every stored row by cosine similarity. The box and the
   filters stick to the top while the table scrolls; the hits sit below the
   sticky area, since a long list pinned there would cover the table. */
import { useDebouncedValue } from "@/components/hooks/common/use-debounced-value";
import { Input } from "@/components/ui/input";
import {
  embeddingsReadyQueryOptions,
  semanticSearchQueryOptions,
} from "@/modules/embeddings/queries";
import { useQuery } from "@tanstack/react-query";
import { LoaderCircle, Search } from "lucide-react";
import type { ReactNode } from "react";
import { VectorSearchResults } from "./VectorSearchResults";

/** Go caps one search at 30 hits (internal/embeddings/search.go maxHits). */
const SEARCH_LIMIT = 30;
const DEBOUNCE_MS = 300;

export function VectorSearch({
  query,
  collection,
  onQueryChange,
  filters,
}: {
  query: string;
  /** Collection filter from the selects; "" keeps every collection's hits. */
  collection: string;
  onQueryChange: (next: { value: string }) => void;
  filters: ReactNode;
}) {
  const trimmed = query.trim();
  const { data: ready = false } = useQuery(embeddingsReadyQueryOptions);
  const { debouncedValue } = useDebouncedValue(trimmed, DEBOUNCE_MS);
  const results = useQuery(
    semanticSearchQueryOptions({ query: debouncedValue, ready, limit: SEARCH_LIMIT }),
  );
  // Still debouncing or embedding: the hits shown may be one query old.
  const pending = ready && trimmed.length > 1 && (debouncedValue !== trimmed || results.isFetching);
  const hits = (results.data ?? []).filter(
    (hit) => collection === "" || hit.collection === collection,
  );

  return (
    <>
      <div className="sticky top-0 z-20 flex flex-col gap-2 bg-base-100 py-2 before:absolute before:inset-x-0 before:-top-6 before:h-6 before:bg-base-100 before:content-['']">
        <div className="flex flex-wrap items-center justify-end gap-2">{filters}</div>
        <div className="flex items-center gap-2 rounded-lg px-3 ring-1 ring-base-content/10 ring-inset">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <Input
            value={query}
            onChange={(event) => onQueryChange({ value: event.target.value })}
            placeholder="Search your library by meaning…"
            aria-label="Search stored vectors"
            className="h-10 flex-1 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            data-test="embeddings-search-input"
          />
          {pending ? (
            <LoaderCircle
              className="size-4 animate-spin text-muted-foreground"
              aria-label="Searching"
            />
          ) : null}
        </div>
      </div>
      {trimmed === "" ? null : (
        <VectorSearchResults
          hits={hits}
          ready={ready}
          searching={pending || results.isPending}
          error={results.error ? String(results.error) : null}
        />
      )}
    </>
  );
}
