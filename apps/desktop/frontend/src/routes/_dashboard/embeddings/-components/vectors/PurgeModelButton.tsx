/* Deletes one model's vectors after a confirmation. Purging the active
   model starts a rebuild; purging an old model just frees the space. */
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
import { embeddingsClient, type StoredVectorModel } from "@/modules/embeddings/embeddings-client";
import { EMBEDDING_COUNTS_KEY, EMBEDDING_VECTORS_KEY } from "@/modules/embeddings/queries";
import { useMutation } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";

export function PurgeModelButton({
  model,
  onPurged,
}: {
  model: StoredVectorModel;
  onPurged: () => void;
}) {
  const purge = useMutation({
    mutationFn: () => embeddingsClient.purgeStoredVectors({ model: model.model }),
    onSuccess: onPurged,
    meta: { invalidates: [EMBEDDING_VECTORS_KEY, EMBEDDING_COUNTS_KEY] },
  });
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={purge.isPending}
          data-test="embeddings-purge-model"
        >
          <Trash2 className="size-4" aria-hidden />
          Purge
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {model.rows} stored vectors?</AlertDialogTitle>
          <AlertDialogDescription>
            {model.active
              ? `These are the active model's vectors (${model.model}). Your rows stay; they are embedded again in the background, and search by meaning finds less until that finishes.`
              : `These came from ${model.model}, which is no longer the active model, so nothing searches them. Deleting them only frees space.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => purge.mutate()}>Delete</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
