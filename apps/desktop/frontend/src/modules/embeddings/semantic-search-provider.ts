/* Backs the assistant's semantic_search tool with Go's local embeddings
   (internal/embeddings Search): the query is embedded on this device and
   matched against the indexed rows. Keyword matching happens in the tool. */
import {
  setSemanticSearchProvider,
  type SemanticSearchProvider,
} from "@repo/ai-chat/tools/semantic-search/provider";
import { embeddingsClient } from "./embeddings-client";

const provider: SemanticSearchProvider = {
  ready: () => embeddingsClient.ready(),
  search: async ({ query, limit, collections }) => {
    const hits = await embeddingsClient.search({ query, limit, collections });
    return hits.map((hit) => ({
      collection: hit.collection,
      key: hit.key,
      title: hit.title,
      subtitle: hit.subtitle,
    }));
  },
};

/** Installs the provider; returns the function that removes it. */
export function installSemanticSearchProvider() {
  setSemanticSearchProvider({ provider });
  return () => setSemanticSearchProvider({ provider: undefined });
}
