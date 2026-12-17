/**
 * Lets a host app give the assistant's `semantic_search` tool meaning-based
 * hits. The desktop registers one backed by its local embeddings; without
 * one, the tool searches by words only.
 */
export { setSemanticSearchProvider } from "@repo/ai-chat/tools/semantic-search/provider";
export type {
  SemanticHit,
  SemanticSearchProvider,
} from "@repo/ai-chat/tools/semantic-search/provider";
