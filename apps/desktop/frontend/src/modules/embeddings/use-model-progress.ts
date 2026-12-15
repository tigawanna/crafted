/* Model and runtime download progress, pushed by Go on embeddings:runtime. */
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { embeddingsClient, type Progress } from "./embeddings-client";
import { EMBEDDING_MODELS_KEY, EMBEDDINGS_READY_KEY } from "./queries";

export function useModelProgress() {
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState<Progress | null>(null);

  useEffect(() => {
    // Catch a download that started before this page subscribed.
    void embeddingsClient.status().then(setProgress);
    return embeddingsClient.onProgress({
      listener: (next) => {
        setProgress(next);
        // A finished download changes what's on disk and whether search can run.
        if (next.phase === "ready" || next.phase === "failed") {
          void queryClient.invalidateQueries({ queryKey: EMBEDDING_MODELS_KEY });
          void queryClient.invalidateQueries({ queryKey: EMBEDDINGS_READY_KEY });
        }
      },
    });
  }, [queryClient]);

  return progress;
}
