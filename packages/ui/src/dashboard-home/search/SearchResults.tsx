/* Hits grouped by collection. Rows with a detail page link to it; the rest are plain cards. */
import { Link } from "@tanstack/react-router";
import type { SearchCollectionKey } from "./collections";

type SearchHit = {
  id: string;
  title: string;
  subtitle?: string;
  snippet: string;
  href?: string;
};

type SearchResultsProps = {
  results: { config: { key: SearchCollectionKey; label: string }; hits: SearchHit[] }[];
  /** Called when a hit is opened, so the sheet can close. */
  onNavigate: () => void;
};

const hitClass =
  "block rounded-xl border border-base-content/15 bg-primary/10 p-3 text-sm shadow-sm transition-colors hover:bg-primary/20";

function HitContent({ hit }: { hit: SearchHit }) {
  return (
    <>
      <p className="font-medium">{hit.title}</p>
      {hit.subtitle ? <p className="text-xs text-muted-foreground">{hit.subtitle}</p> : null}
      {hit.snippet ? (
        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{hit.snippet}</p>
      ) : null}
    </>
  );
}

export function SearchResults({ results, onNavigate }: SearchResultsProps) {
  if (results.every((r) => r.hits.length === 0)) {
    return <p className="text-sm text-muted-foreground">No matches found.</p>;
  }
  return (
    <div className="flex flex-col gap-4">
      {results.map(({ config, hits }) =>
        hits.length === 0 ? null : (
          <section key={config.key} className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {config.label} ({hits.length})
            </h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {hits.map((hit) =>
                hit.href ? (
                  <Link
                    key={hit.id}
                    to={hit.href}
                    onClick={onNavigate}
                    className={hitClass}
                    data-test={`dashboard-search-hit-${config.key}`}
                  >
                    <HitContent hit={hit} />
                  </Link>
                ) : (
                  <div
                    key={hit.id}
                    className={hitClass}
                    data-test={`dashboard-search-hit-${config.key}`}
                  >
                    <HitContent hit={hit} />
                  </div>
                ),
              )}
            </div>
          </section>
        ),
      )}
    </div>
  );
}
