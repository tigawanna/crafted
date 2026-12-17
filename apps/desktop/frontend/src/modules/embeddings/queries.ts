/* React Query keys and options for Settings → Embeddings and semantic search. */
import { queryOptions } from "@tanstack/react-query";
import { embeddingsClient } from "./embeddings-client";

export const EMBEDDING_MODELS_KEY = ["embeddings", "models"];
export const EMBEDDINGS_READY_KEY = ["embeddings", "ready"];
export const EMBEDDING_INDEX_KEY = ["embeddings", "index"];
export const EMBEDDING_COUNTS_KEY = ["embeddings", "counts"];
export const EMBEDDING_HISTORY_KEY = ["embeddings", "history"];
export const EMBEDDING_PROGRESS_KEY = ["embeddings", "progress"];
export const EMBEDDING_COOL_DOWN_KEY = ["embeddings", "cool-down"];

export const embeddingModelsQueryOptions = queryOptions({
  queryKey: EMBEDDING_MODELS_KEY,
  queryFn: () => embeddingsClient.models(),
});

export const embeddingsReadyQueryOptions = queryOptions({
  queryKey: EMBEDDINGS_READY_KEY,
  queryFn: () => embeddingsClient.ready(),
});

export const embeddingIndexQueryOptions = queryOptions({
  queryKey: EMBEDDING_INDEX_KEY,
  queryFn: () => embeddingsClient.indexStatus(),
});

export const embeddingCountsQueryOptions = queryOptions({
  queryKey: EMBEDDING_COUNTS_KEY,
  queryFn: () => embeddingsClient.counts(),
});

export const embeddingCoolDownQueryOptions = queryOptions({
  queryKey: EMBEDDING_COOL_DOWN_KEY,
  queryFn: () => embeddingsClient.coolDown(),
});

export const embeddingHistoryQueryOptions = queryOptions({
  queryKey: EMBEDDING_HISTORY_KEY,
  queryFn: () => embeddingsClient.indexHistory(),
});

/** The latest download or runtime-staging update. Go pushes the rest through
    useEmbeddingsLive, which writes them into this query's cache. */
export const embeddingProgressQueryOptions = queryOptions({
  queryKey: EMBEDDING_PROGRESS_KEY,
  queryFn: () => embeddingsClient.status(),
});

/** Semantic hits for one query; empty until a model is ready. */
export function semanticSearchQueryOptions({ query, ready }: { query: string; ready: boolean }) {
  const trimmed = query.trim();
  return queryOptions({
    queryKey: ["embeddings", "search", trimmed],
    queryFn: () => embeddingsClient.search({ query: trimmed }),
    enabled: ready && trimmed.length > 1,
    staleTime: 30_000,
  });
}
