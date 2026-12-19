/* The Settings → Embeddings switches, read and saved through Go
   (internal/embeddings/settings.go). The Activity tab and Settings render the
   same hook, so a change in one shows in the other at once. */
import {
  CoreMode,
  embeddingsClient,
  type EmbeddingSettings,
} from "@/modules/embeddings/embeddings-client";
import {
  EMBEDDING_INDEX_KEY,
  EMBEDDING_SETTINGS_KEY,
  embeddingCoreThreadsQueryOptions,
  embeddingSettingsQueryOptions,
} from "@/modules/embeddings/queries";
import { useMutation, useQuery } from "@tanstack/react-query";

const DEFAULTS: EmbeddingSettings = {
  enabled: true,
  coolDown: true,
  cores: CoreMode.CoresBalanced,
};

export function useEmbeddingSettings() {
  const { data = DEFAULTS } = useQuery(embeddingSettingsQueryOptions);
  const { data: threads } = useQuery(embeddingCoreThreadsQueryOptions);
  const save = useMutation({
    mutationFn: (next: EmbeddingSettings) => embeddingsClient.setSettings({ settings: next }),
    meta: { invalidates: [EMBEDDING_SETTINGS_KEY, EMBEDDING_INDEX_KEY] },
  });
  // Show the value being saved straight away, not after the round trip.
  const settings = save.isPending && save.variables ? save.variables : data;
  return {
    settings,
    balancedThreads: threads?.[CoreMode.CoresBalanced] ?? 1,
    allThreads: threads?.[CoreMode.CoresAll] ?? 1,
    update: (change: Partial<EmbeddingSettings>) => save.mutate({ ...settings, ...change }),
    error: save.error,
  };
}
