/* Typed client over the Go embeddings bindings (internal/embeddings/service.go):
   models, the index, and semantic search. Null slices from Go become []. */
import { Events } from "@wailsio/runtime";
import { EmbeddingsIndex, EmbeddingsRuntime } from "../../../bindings/events";
import type {
  EmbeddingSettings,
  IndexStatus,
  Progress,
  StoredVectorQuery,
} from "../../../bindings/github.com/tigawanna/crafted/apps/desktop/internal/embeddings/models";
import * as Embeddings from "../../../bindings/github.com/tigawanna/crafted/apps/desktop/internal/embeddings/service";

export { CoreMode } from "../../../bindings/github.com/tigawanna/crafted/apps/desktop/internal/embeddings/models";
export type {
  CollectionCount,
  EmbeddingSettings,
  EmbeddingModelStatus,
  IndexRun,
  IndexStatus,
  Progress,
  SearchHit,
  StoredVector,
  StoredVectorModel,
  StoredVectorPage,
  StoredVectorQuery,
} from "../../../bindings/github.com/tigawanna/crafted/apps/desktop/internal/embeddings/models";

export const embeddingsClient = {
  models: async () => (await Embeddings.Models()) ?? [],
  modelsDir: () => Embeddings.ModelsDir(),
  ready: () => Embeddings.Ready(),
  status: () => Embeddings.Status(),
  downloadModel: ({ id }: { id: string }) => Embeddings.DownloadModel(id),
  selectModel: ({ id }: { id: string }) => Embeddings.SelectModel(id),
  deleteModel: ({ id }: { id: string }) => Embeddings.DeleteModel(id),
  /** Opens the system file manager on the model (or the shared models folder). */
  revealModel: ({ id }: { id: string }) => Embeddings.RevealModel(id),
  indexStatus: () => Embeddings.IndexStatus(),
  indexHistory: async () => (await Embeddings.IndexHistory()) ?? [],
  counts: async () => (await Embeddings.Counts()) ?? [],
  reindex: () => Embeddings.Reindex(),
  /** On/off, cool-down and core mode (Settings → Embeddings). */
  settings: () => Embeddings.Settings(),
  setSettings: ({ settings }: { settings: EmbeddingSettings }) => Embeddings.SetSettings(settings),
  /** Threads each core mode means on this machine. */
  coreThreads: async () => (await Embeddings.CoreThreads()) ?? {},
  /** Stops the index pass in flight; the next edit or start picks up the rest. */
  cancelIndexing: () => Embeddings.CancelIndexing(),
  /** Holds background indexing for `minutes`; a catch-up pass runs after. */
  pauseIndexing: ({ minutes }: { minutes: number }) => Embeddings.PauseIndexing(minutes),
  resumeIndexing: () => Embeddings.ResumeIndexing(),
  cancelDownload: () => Embeddings.CancelDownload(),
  deleteEmbeddings: () => Embeddings.DeleteEmbeddings(),
  /** One page of what the indexer wrote, for the Stored vectors tab. */
  storedVectors: async ({ query }: { query: StoredVectorQuery }) => {
    const page = await Embeddings.StoredVectors(query);
    return { total: page.total, rows: page.rows ?? [] };
  },
  /** Model keys with vectors and how many each has. */
  storedVectorModels: async () => (await Embeddings.StoredVectorModels()) ?? [],
  /** Deletes one model key's vectors; Go rebuilds them if it is the active one. */
  purgeStoredVectors: ({ model }: { model: string }) => Embeddings.PurgeStoredVectors(model),
  /** Nearest rows by meaning. `collections` narrows the search in Go; [] or
   *  omitted searches every collection. */
  search: async ({
    query,
    limit = 12,
    collections = [],
  }: {
    query: string;
    limit?: number;
    collections?: readonly string[];
  }) => (await Embeddings.Search(query, limit, [...collections])) ?? [],
  onProgress({ listener }: { listener: (progress: Progress) => void }) {
    return Events.On(EmbeddingsRuntime, (event: { data: Progress }) => listener(event.data));
  },
  onIndex({ listener }: { listener: (status: IndexStatus) => void }) {
    return Events.On(EmbeddingsIndex, (event: { data: IndexStatus }) => listener(event.data));
  },
};
