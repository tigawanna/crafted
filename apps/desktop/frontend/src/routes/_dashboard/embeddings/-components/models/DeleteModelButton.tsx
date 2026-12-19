/* Delete a downloaded model, after a confirmation that says what it costs:
   the folder is shared, so other apps lose it too. */
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { EmbeddingModelStatus } from "@/modules/embeddings/embeddings-client";
import { embeddingsClient } from "@/modules/embeddings/embeddings-client";
import { formatBytes } from "@/modules/embeddings/format";
import { EMBEDDING_MODELS_KEY, EMBEDDINGS_READY_KEY } from "@/modules/embeddings/queries";
import { unwrapUnknownError } from "@repo/utils/errors";
import { useMutation } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

function consequence({ model }: { model: EmbeddingModelStatus }) {
  const others = model.sharedWith ?? [];
  const freed = `This frees ${formatBytes({ bytes: model.onDiskBytes })}.`;
  if (others.length > 0) {
    return `${others.join(" and ")} also ${others.length === 1 ? "uses" : "use"} it and will have to download it again. ${freed}`;
  }
  if (model.active) {
    return `It is the model in use: search by meaning stops until you download it again. ${freed}`;
  }
  return freed;
}

export function DeleteModelButton({ model }: { model: EmbeddingModelStatus }) {
  const remove = useMutation({
    mutationFn: () => embeddingsClient.deleteModel({ id: model.id }),
    onError: (err: unknown) =>
      toast.error(`Could not delete ${model.name}`, {
        description: unwrapUnknownError(err).message,
      }),
    meta: { invalidates: [EMBEDDING_MODELS_KEY, EMBEDDINGS_READY_KEY] },
  });
  return (
    <AlertDialog>
      <Tooltip>
        <TooltipTrigger asChild>
          <AlertDialogTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Delete ${model.name}`}
              disabled={remove.isPending}
              data-test={`embedding-model-delete-${model.id}`}
            >
              <Trash2 className="size-4" aria-hidden />
            </Button>
          </AlertDialogTrigger>
        </TooltipTrigger>
        <TooltipContent>Delete from disk</TooltipContent>
      </Tooltip>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {model.name}?</AlertDialogTitle>
          <AlertDialogDescription>{consequence({ model })}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction onClick={() => remove.mutate()}>Delete</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
