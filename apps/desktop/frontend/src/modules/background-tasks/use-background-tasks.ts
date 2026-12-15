/* Live background tasks, from the embeddings state useEmbeddingsLive keeps
   in the React Query cache. */
import {
  embeddingIndexQueryOptions,
  embeddingProgressQueryOptions,
} from "@/modules/embeddings/queries";
import { useQuery } from "@tanstack/react-query";
import { backgroundTasks } from "./background-tasks";

export function useBackgroundTasks() {
  const { data: progress } = useQuery(embeddingProgressQueryOptions);
  const { data: index } = useQuery(embeddingIndexQueryOptions);
  return backgroundTasks({ progress, index });
}
