/**
 * Where `semantic_search` gets meaning-based hits. The desktop registers one
 * that asks Go to embed the query (internal/embeddings Search); the web has
 * none yet, so the tool answers from keywords alone there.
 */
export type SemanticHit = {
  collection: string;
  /** The row's id. */
  key: string;
  title: string;
  subtitle?: string;
};

export type SemanticSearchProvider = {
  /** False while no embedding model is downloaded and selected. */
  ready: () => Promise<boolean>;
  search: (input: { query: string; limit: number }) => Promise<SemanticHit[]>;
};

let current: SemanticSearchProvider | undefined;

export function setSemanticSearchProvider({
  provider,
}: {
  provider: SemanticSearchProvider | undefined;
}) {
  current = provider;
}

export function getSemanticSearchProvider(): SemanticSearchProvider | undefined {
  return current;
}
