/* Settings → Embeddings: only switches. Whether embedding runs at all, which
   model, how hard it may work. Watching the work (progress, coverage, recent
   passes) is on the Embeddings page, linked at the bottom. */
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmbeddingSwitch } from "@/modules/embeddings/controls/EmbeddingSwitch";
import { SpeedControls } from "@/modules/embeddings/controls/SpeedControls";
import { useEmbeddingSettings } from "@/modules/embeddings/controls/use-embedding-settings";
import { embeddingsClient } from "@/modules/embeddings/embeddings-client";
import {
  EMBEDDING_MODELS_KEY,
  EMBEDDINGS_READY_KEY,
  embeddingModelsQueryOptions,
} from "@/modules/embeddings/queries";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { SettingsCard } from "./SettingsCard";

export function EmbeddingsSettingsCard() {
  const { settings } = useEmbeddingSettings();
  return (
    <SettingsCard
      id="embeddings"
      title="Embeddings"
      description="Search by meaning runs a small model on this computer. Nothing leaves your device."
    >
      <EmbeddingSwitch />
      <div
        className={
          settings.enabled
            ? "flex flex-col gap-4"
            : "pointer-events-none flex flex-col gap-4 opacity-50"
        }
      >
        <ModelPicker />
        <SpeedControls />
      </div>
      <p className="text-xs text-muted-foreground">
        Progress, coverage and recent passes are on the{" "}
        <Link
          to="/embeddings"
          search={{ tab: "activity" }}
          className="underline hover:text-base-content"
        >
          Embeddings page
        </Link>
        .
      </p>
    </SettingsCard>
  );
}

function ModelPicker() {
  const models = useQuery(embeddingModelsQueryOptions);
  const select = useMutation({
    mutationFn: (id: string) => embeddingsClient.selectModel({ id }),
    meta: { invalidates: [EMBEDDING_MODELS_KEY, EMBEDDINGS_READY_KEY] },
  });
  const downloaded = (models.data ?? []).filter((model) => model.downloaded);
  const active = (models.data ?? []).find((model) => model.active);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-base-content/10 p-3">
      <div className="flex flex-col gap-0.5 text-sm">
        <span>Model</span>
        <span className="text-xs text-muted-foreground">
          Models in the same family share one index, so switching between them keeps it.{" "}
          <Link
            to="/embeddings"
            search={{ tab: "models" }}
            className="underline hover:text-base-content"
          >
            Download or delete models
          </Link>
        </span>
      </div>
      {downloaded.length === 0 ? (
        <Link
          to="/embeddings"
          search={{ tab: "models" }}
          className="text-sm text-primary hover:underline"
          data-test="embedding-settings-get-model"
        >
          Download a model
        </Link>
      ) : (
        <Select
          value={active?.id ?? ""}
          onValueChange={(id) => select.mutate(id)}
          disabled={select.isPending}
        >
          <SelectTrigger className="w-60" data-test="embedding-settings-model">
            <SelectValue placeholder="Pick a model" />
          </SelectTrigger>
          <SelectContent>
            {downloaded.map((model) => (
              <SelectItem key={model.id} value={model.id}>
                {model.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}
