/* One model: name, size, where it lives, and Download / Use / Delete. */
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { EmbeddingModelStatus } from "@/modules/embeddings/embeddings-client";
import { embeddingsClient } from "@/modules/embeddings/embeddings-client";
import { formatBytes } from "@/modules/embeddings/format";
import {
  EMBEDDING_COUNTS_KEY,
  EMBEDDING_MODELS_KEY,
  EMBEDDINGS_READY_KEY,
} from "@/modules/embeddings/queries";
import { unwrapUnknownError } from "@repo/utils/errors";
import { useMutation } from "@tanstack/react-query";
import { Download, Trash2 } from "lucide-react";
import { toast } from "sonner";

const invalidates = [EMBEDDING_MODELS_KEY, EMBEDDINGS_READY_KEY, EMBEDDING_COUNTS_KEY];

function onError({ action }: { action: string }) {
  return (err: unknown) =>
    toast.error(`Could not ${action} the model`, { description: unwrapUnknownError(err).message });
}

export function EmbeddingModelRow({ model }: { model: EmbeddingModelStatus }) {
  const download = useMutation({
    mutationFn: () => embeddingsClient.downloadModel({ id: model.id }),
    onSuccess: () => toast.success(`${model.name} downloaded`),
    onError: onError({ action: "download" }),
    meta: { invalidates },
  });
  const select = useMutation({
    mutationFn: () => embeddingsClient.selectModel({ id: model.id }),
    onSuccess: () => toast.success(`Using ${model.name}; re-indexing the library`),
    onError: onError({ action: "use" }),
    meta: { invalidates },
  });
  const remove = useMutation({
    mutationFn: () => embeddingsClient.deleteModel({ id: model.id }),
    onSuccess: () => toast.success(`${model.name} deleted`),
    onError: onError({ action: "delete" }),
    meta: { invalidates },
  });
  const size = model.downloaded ? model.onDiskBytes : model.approxBytes;

  return (
    <li
      className="flex flex-col gap-2 rounded-box border border-base-content/10 p-4"
      data-test={`embedding-model-${model.id}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{model.name}</span>
        {model.active ? <Badge>Active</Badge> : null}
        <span className="text-sm text-muted-foreground">
          {model.downloaded ? "" : "about "}
          {formatBytes({ bytes: size })}
        </span>
      </div>
      <p className="text-sm text-muted-foreground">{model.description}</p>
      <p className="truncate font-mono text-xs text-muted-foreground" title={model.path}>
        {model.path}
      </p>
      <div className="flex flex-wrap gap-2">
        {model.downloaded ? null : (
          <Button size="sm" onClick={() => download.mutate()} disabled={download.isPending}>
            <Download className="size-4" aria-hidden />
            {download.isPending ? "Downloading…" : "Download"}
          </Button>
        )}
        {model.downloaded && !model.active ? (
          <Button size="sm" onClick={() => select.mutate()} disabled={select.isPending}>
            Use this model
          </Button>
        ) : null}
        {model.downloaded && model.removable ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => remove.mutate()}
            disabled={remove.isPending}
            data-test={`embedding-model-delete-${model.id}`}
          >
            <Trash2 className="size-4" aria-hidden />
            Delete
          </Button>
        ) : null}
      </div>
    </li>
  );
}
