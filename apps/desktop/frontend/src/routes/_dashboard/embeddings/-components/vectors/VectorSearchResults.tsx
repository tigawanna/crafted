/* The hits for the search box, nearest first, each with how close it is.
   Clicking one opens the row, as a search hit in the palette does. */
import type { SearchHit } from "@/modules/embeddings/embeddings-client";
import { useNavigate } from "@tanstack/react-router";

export function VectorSearchResults({
  hits,
  ready,
  searching,
  error,
}: {
  hits: SearchHit[];
  ready: boolean;
  searching: boolean;
  error: string | null;
}) {
  const navigate = useNavigate();
  if (!ready) {
    return (
      <p className="text-sm text-muted-foreground">
        Download a model on the Models tab to search by meaning.
      </p>
    );
  }
  if (error) return <p className="text-sm text-warning">Search failed: {error}</p>;
  if (hits.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {searching
          ? "Searching…"
          : "No stored row is close to that. Embedding may be off in Settings."}
      </p>
    );
  }
  return (
    <ul
      className="flex flex-col divide-y divide-base-content/5 rounded-lg ring-1 ring-base-content/10 ring-inset"
      data-test="embeddings-search-results"
    >
      {hits.map((hit) => (
        <li key={`${hit.collection}:${hit.key}`}>
          <button
            type="button"
            className="flex w-full items-baseline gap-3 px-3 py-2 text-left text-sm hover:bg-base-content/5"
            onClick={() => void navigate({ href: hit.route })}
            data-test="embeddings-search-hit"
          >
            <span className="min-w-0 flex-1 truncate">
              {hit.title}
              {hit.subtitle ? (
                <span className="text-muted-foreground"> · {hit.subtitle}</span>
              ) : null}
            </span>
            <span className="text-xs text-muted-foreground">{hit.label}</span>
            <span
              className="w-12 text-right text-xs tabular-nums text-muted-foreground"
              title="Cosine similarity: 1 is the same meaning"
            >
              {(1 - hit.distance).toFixed(2)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
