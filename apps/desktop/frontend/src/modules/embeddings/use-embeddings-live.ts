/* One subscription to Go's embeddings events for the whole app, mounted by the
   dashboard shell. Events land in the React Query cache, so the status bar,
   Settings → Embeddings and search all read the same live state. It also
   gives the assistant's semantic_search tool its Go-backed provider. */
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { embeddingsClient } from "./embeddings-client";
import { installSemanticSearchProvider } from "./semantic-search-provider";
import {
  EMBEDDING_COUNTS_KEY,
  EMBEDDING_HISTORY_KEY,
  EMBEDDING_INDEX_KEY,
  EMBEDDING_MODELS_KEY,
  EMBEDDING_PROGRESS_KEY,
  EMBEDDINGS_READY_KEY,
} from "./queries";

export function useEmbeddingsLive() {
  const queryClient = useQueryClient();
  useEffect(() => installSemanticSearchProvider(), []);
  useEffect(() => {
    const offProgress = embeddingsClient.onProgress({
      listener: (progress) => {
        queryClient.setQueryData(EMBEDDING_PROGRESS_KEY, progress);
        // A finished download changes what's on disk and whether search can run.
        if (progress.phase === "ready" || progress.phase === "failed") {
          void queryClient.invalidateQueries({ queryKey: EMBEDDING_MODELS_KEY });
          void queryClient.invalidateQueries({ queryKey: EMBEDDINGS_READY_KEY });
        }
      },
    });
    const offIndex = embeddingsClient.onIndex({
      listener: (status) => {
        queryClient.setQueryData(EMBEDDING_INDEX_KEY, status);
        // Counts and history change when a pass ends; mid-pass, done/total is enough.
        if (!status.running) {
          void queryClient.invalidateQueries({ queryKey: EMBEDDING_COUNTS_KEY });
          void queryClient.invalidateQueries({ queryKey: EMBEDDING_HISTORY_KEY });
        }
      },
    });
    return () => {
      offProgress();
      offIndex();
    };
  }, [queryClient]);
}
