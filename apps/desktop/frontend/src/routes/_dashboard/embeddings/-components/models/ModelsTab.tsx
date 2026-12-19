/* Models tab: the EmbeddingGemma bundles this device can run. They live in a
   folder shared by every app using the same convention, so a model another
   app downloaded is already here. */
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { embeddingsClient } from "@/modules/embeddings/embeddings-client";
import { embeddingModelsQueryOptions } from "@/modules/embeddings/queries";
import { useQuery } from "@tanstack/react-query";
import { FolderOpen } from "lucide-react";
import { TabHeader } from "../TabHeader";
import { ModelRow } from "./ModelRow";

export function ModelsTab() {
  const models = useQuery(embeddingModelsQueryOptions);
  const catalog = models.data ?? [];

  return (
    <section className="flex flex-col gap-3" data-test="embedding-models">
      <TabHeader
        title="Models"
        description="One model embeds your library. Models are shared with other apps on this computer, so each one downloads once."
        action={<FolderButton />}
      />
      <ul className="flex flex-col gap-2">
        {catalog.map((model) => (
          <ModelRow key={model.id} model={model} />
        ))}
        {models.isPending
          ? [0, 1, 2].map((index) => (
              <li key={index} className="h-[74px] animate-pulse rounded-lg bg-base-content/5" />
            ))
          : null}
      </ul>
      {models.error ? (
        <p className="text-sm text-error">Could not read the models: {String(models.error)}</p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        All EmbeddingGemma 2 models share one text encoder, so switching between them keeps the
        index. The smallest is enough for text.
      </p>
    </section>
  );
}

/** Opens the shared models folder in the file manager. */
function FolderButton() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Open the models folder"
          onClick={() => void embeddingsClient.revealModel({ id: "" })}
          data-test="embedding-models-folder"
        >
          <FolderOpen className="size-4" aria-hidden />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Open the models folder</TooltipContent>
    </Tooltip>
  );
}
