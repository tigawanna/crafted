/* Stored vectors: what the indexer has written to this device's database,
   page by page. Search them by meaning, filter by collection or model,
   optionally carry the float32 values so one can be copied out, and purge a
   model's vectors. */
import { Switch } from "@/components/ui/switch";
import type { StoredVectorQuery } from "@/modules/embeddings/embeddings-client";
import { storedVectorsQueryOptions } from "@/modules/embeddings/queries";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { TabHeader } from "../TabHeader";
import { VectorFilters } from "./VectorFilters";
import { VectorPager } from "./VectorPager";
import { VectorSearch } from "./VectorSearch";
import { VectorTable } from "./VectorTable";

const PAGE_SIZE = 50;

export function StoredVectorsTab() {
  const [collection, setCollection] = useState("");
  const [model, setModel] = useState("");
  const [includeVectors, setIncludeVectors] = useState(false);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const query = {
    collection,
    model,
    includeVectors,
    limit: PAGE_SIZE,
    offset: page * PAGE_SIZE,
  } satisfies StoredVectorQuery;
  const vectors = useQuery(storedVectorsQueryOptions({ query }));

  return (
    <section className="flex flex-col gap-3" data-test="embeddings-vectors">
      {/* mb-3 plus the gap-3 above gives 24px: the sticky search bar's
          cover strip (before:-top-6 in VectorSearch) reaches that far up,
          so less room would hide this text even before scrolling. */}
      <div className="mb-3">
        <TabHeader
          title="Stored vectors"
          description="What the embedding model has written to the local database. Vectors never sync; each device builds its own."
        />
      </div>
      <VectorSearch
        query={search}
        collection={collection}
        onQueryChange={({ value }) => setSearch(value)}
        filters={
          <>
            <VectorFilters
              collection={collection}
              model={model}
              onCollectionChange={({ value }) => {
                setCollection(value);
                setPage(0);
              }}
              onModelChange={({ value }) => {
                setModel(value);
                setPage(0);
              }}
            />
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Switch
                checked={includeVectors}
                onCheckedChange={setIncludeVectors}
                aria-label="Include vector values"
                data-test="embeddings-include-vectors"
              />
              Include values
            </label>
          </>
        }
      />
      <VectorTable
        rows={vectors.data?.rows ?? []}
        includeVectors={includeVectors}
        loading={vectors.isPending}
      />
      {vectors.error ? (
        <p className="text-sm text-warning">
          Could not read stored vectors: {String(vectors.error)}
        </p>
      ) : null}
      <VectorPager
        page={page}
        pageSize={PAGE_SIZE}
        total={vectors.data?.total ?? 0}
        onPageChange={({ page: next }) => setPage(next)}
      />
    </section>
  );
}
