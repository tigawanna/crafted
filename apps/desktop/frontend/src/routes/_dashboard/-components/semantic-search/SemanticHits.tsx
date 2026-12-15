/* Search by meaning, above the keyword hits in the dashboard search. Go embeds
   the query with the local EmbeddingGemma model and returns the nearest rows
   across the library, each with the link that opens it (a detail page, or a
   list with open=<id>). Shows nothing until a model is downloaded. */
import {
  embeddingsReadyQueryOptions,
  semanticSearchQueryOptions,
} from "@/modules/embeddings/queries";
import { useDebouncedValue } from "@/components/hooks/common/use-debounced-value";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";

const hitClass =
  "block rounded-xl border border-base-content/15 bg-primary/10 p-3 text-sm shadow-sm transition-colors hover:bg-primary/20";

export function SemanticHits({ query, onNavigate }: { query: string; onNavigate: () => void }) {
  const { data: ready = false } = useQuery(embeddingsReadyQueryOptions);
  // Each embed takes a moment; wait for a pause in typing.
  const { debouncedValue: debounced } = useDebouncedValue(query, 300);
  const { data: hits = [], isFetching } = useQuery(
    semanticSearchQueryOptions({ query: debounced, ready }),
  );
  if (!ready || (hits.length === 0 && !isFetching)) return null;

  return (
    <section className="flex flex-col gap-2" data-test="dashboard-search-semantic">
      <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <Sparkles className="size-3.5" aria-hidden />
        Closest in meaning {isFetching ? "…" : `(${hits.length})`}
      </h3>
      <div className="grid gap-2 sm:grid-cols-2">
        {hits.map((hit) => (
          <Link
            key={`${hit.collection}:${hit.key}`}
            to={hit.route}
            onClick={onNavigate}
            className={hitClass}
            data-test={`dashboard-search-semantic-hit-${hit.collection}`}
          >
            <p className="font-medium">{hit.title}</p>
            <p className="text-xs text-muted-foreground">
              {hit.label}
              {hit.subtitle ? ` · ${hit.subtitle}` : ""}
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}
