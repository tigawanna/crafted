/* Typed client over the Go embeddings bindings (internal/embeddings/service.go):
   models, the index, and semantic search. Null slices from Go become []. */
import { Events } from "@wailsio/runtime";
import { EmbeddingsIndex, EmbeddingsRuntime } from "../../../bindings/events";
import type {
  IndexStatus,
  Progress,
} from "../../../bindings/github.com/tigawanna/crafted/apps/desktop/internal/embeddings/models";
import * as Embeddings from "../../../bindings/github.com/tigawanna/crafted/apps/desktop/internal/embeddings/service";

export type {
  CollectionCount,
  EmbeddingModelStatus,
  IndexRun,
  IndexStatus,
  Progress,
  SearchHit,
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
  /** Whether background indexing rests between embeds to keep the CPU cool. */
  coolDown: () => Embeddings.CoolDown(),
  setCoolDown: ({ on }: { on: boolean }) => Embeddings.SetCoolDown(on),
  /** Stops the index pass in flight; the next edit or start picks up the rest. */
  cancelIndexing: () => Embeddings.CancelIndexing(),
  /** Holds background indexing for `minutes`; a catch-up pass runs after. */
  pauseIndexing: ({ minutes }: { minutes: number }) => Embeddings.PauseIndexing(minutes),
  resumeIndexing: () => Embeddings.ResumeIndexing(),
  cancelDownload: () => Embeddings.CancelDownload(),
  deleteEmbeddings: () => Embeddings.DeleteEmbeddings(),
  search: async ({ query, limit = 12 }: { query: string; limit?: number }) =>
    (await Embeddings.Search(query, limit)) ?? [],
  onProgress({ listener }: { listener: (progress: Progress) => void }) {
    return Events.On(EmbeddingsRuntime, (event: { data: Progress }) => listener(event.data));
  },
  onIndex({ listener }: { listener: (status: IndexStatus) => void }) {
    return Events.On(EmbeddingsIndex, (event: { data: IndexStatus }) => listener(event.data));
  },
};
