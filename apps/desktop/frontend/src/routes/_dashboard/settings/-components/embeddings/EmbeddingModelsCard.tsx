/* Settings → Embeddings: the EmbeddingGemma models this device can run on
   LiteRT. Several may be downloaded at once; each shows its path and size and
   can be deleted. Only the active one embeds the library. */
import { embeddingModelsQueryOptions } from "@/modules/embeddings/queries";
import { useModelProgress } from "@/modules/embeddings/use-model-progress";
import { useQuery } from "@tanstack/react-query";
import { SettingsCard } from "../SettingsCard";
import { DownloadProgress } from "./DownloadProgress";
import { EmbeddingModelRow } from "./EmbeddingModelRow";

export function EmbeddingModelsCard() {
  const { data: models = [] } = useQuery(embeddingModelsQueryOptions);
  const progress = useModelProgress();

  return (
    <SettingsCard
      id="embedding-models"
      title="Models"
      description="Search by meaning runs on this device with EmbeddingGemma on Google's LiteRT runtime. Pick a model and download it; the runtime downloads with the first one. The smallest is enough for a personal library."
    >
      <DownloadProgress progress={progress} />
      <ul className="flex flex-col gap-3" data-test="embedding-models">
        {models.map((model) => (
          <EmbeddingModelRow key={model.id} model={model} />
        ))}
      </ul>
    </SettingsCard>
  );
}
