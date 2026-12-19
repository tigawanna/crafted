/* Upkeep actions the assistant may run after the user approves them on a card
   (run_maintenance). Each calls the same Go binding as its Settings button. */
import type {
  RunMaintenanceToolInput,
  RunMaintenanceToolOutput,
} from "@repo/isomorphic/agentic/tool-schemas/settings/index";
import { goStoreClient } from "@/data-access-layer/app-db/go/store-client";
import { embeddingsClient } from "@/modules/embeddings/embeddings-client";
import { formatBytes } from "@/modules/embeddings/format";
import { telemetryClient } from "@/modules/telemetry/telemetry-client";

async function useModel({ modelId }: { modelId: string }): Promise<RunMaintenanceToolOutput> {
  const model = (await embeddingsClient.models()).find((entry) => entry.id === modelId);
  if (!model) {
    throw new Error(`No embedding model has id ${modelId}. Read the ids with get_app_status.`);
  }
  if (model.downloaded) {
    await embeddingsClient.selectModel({ id: modelId });
    return {
      action: "use_embedding_model",
      finished: false,
      message: `${model.name} is now the search model; the index rebuilds in the background.`,
    };
  }
  // A download takes minutes: start it, select the model once it lands, and answer now.
  void embeddingsClient
    .downloadModel({ id: modelId })
    .then(() => embeddingsClient.selectModel({ id: modelId }))
    .catch((error: unknown) => console.warn("Embedding model download failed", error));
  return {
    action: "use_embedding_model",
    finished: false,
    message: `Downloading ${model.name} (about ${formatBytes({ bytes: model.approxBytes })}); it becomes the search model when done. Progress shows in Settings → Embeddings.`,
  };
}

export async function runMaintenance(
  input: RunMaintenanceToolInput,
): Promise<RunMaintenanceToolOutput> {
  const { action } = input;
  switch (action) {
    case "sync_now": {
      const summary = await goStoreClient.syncNow();
      const errors = summary.errors ?? [];
      return {
        action,
        finished: true,
        message: summary.deferred
          ? "The server asked to hold this sync; it retries on its own."
          : `Sent ${summary.pushed} and received ${summary.pulled} changes.${errors.length ? ` Errors: ${errors.join("; ")}` : ""}`,
        facts: { pushed: summary.pushed, pulled: summary.pulled, errors: errors.length },
      };
    }
    case "reindex_embeddings":
      await embeddingsClient.reindex();
      return { action, finished: false, message: "Rebuilding the search index in the background." };
    case "pause_indexing": {
      const minutes = input.minutes ?? 30;
      await embeddingsClient.pauseIndexing({ minutes });
      return { action, finished: true, message: `Indexing is paused for ${minutes} minutes.` };
    }
    case "resume_indexing":
      await embeddingsClient.resumeIndexing();
      return { action, finished: true, message: "Indexing resumed." };
    case "set_cool_down": {
      const settings = await embeddingsClient.settings();
      await embeddingsClient.setSettings({ settings: { ...settings, coolDown: input.on ?? true } });
      return { action, finished: true, message: `Cool-down is ${input.on ? "on" : "off"}.` };
    }
    case "use_embedding_model":
      return useModel({ modelId: input.modelId ?? "" });
    case "clear_performance_history":
      await telemetryClient.clearHistory();
      return { action, finished: true, message: "Performance history is cleared." };
  }
}
