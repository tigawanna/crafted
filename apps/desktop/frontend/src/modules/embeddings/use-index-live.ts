/* The indexer's status, pushed by Go on embeddings:index while a pass runs. */
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { embeddingsClient } from "./embeddings-client";
import { EMBEDDING_COUNTS_KEY, EMBEDDING_INDEX_KEY } from "./queries";

export function useIndexLive() {
  const queryClient = useQueryClient();
  useEffect(() => {
    return embeddingsClient.onIndex({
      listener: (status) => {
        queryClient.setQueryData(EMBEDDING_INDEX_KEY, status);
        // Counts change when a pass ends; mid-pass the progress bar is enough.
        if (!status.running) void queryClient.invalidateQueries({ queryKey: EMBEDDING_COUNTS_KEY });
      },
    });
  }, [queryClient]);
}
