/* Drop every stored vector, after a confirmation. The indexer rebuilds them
   right away, so this is a reset, not a way to turn search off. */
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
import { embeddingsClient } from "@/modules/embeddings/embeddings-client";
import { EMBEDDING_COUNTS_KEY } from "@/modules/embeddings/queries";
import { useMutation } from "@tanstack/react-query";

export function ForgetVectorsButton({ disabled }: { disabled: boolean }) {
  const forget = useMutation({
    mutationFn: () => embeddingsClient.deleteEmbeddings(),
    meta: { invalidates: [EMBEDDING_COUNTS_KEY] },
  });
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="sm" disabled={disabled || forget.isPending}>
          Rebuild from scratch
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Rebuild the index from scratch?</AlertDialogTitle>
          <AlertDialogDescription>
            Every stored vector is deleted and the library is embedded again in the background.
            Search by meaning finds less until that finishes.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => forget.mutate()}>Rebuild</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
