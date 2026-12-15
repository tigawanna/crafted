/* One model: name, size and what it is for, then its controls on the right.
   Downloaded: show in folder, delete, and a switch to make it the active one
   (clicking anywhere on the row does the same). Not downloaded: one Download
   button, and a progress bar while it runs.

   Three looks, so the state reads at a glance: the active model has a solid
   primary border and tint; a downloaded one a plain raised card; one not on
   disk a dashed outline. Every row lifts on hover. */
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { EmbeddingModelStatus } from "@/modules/embeddings/embeddings-client";
import { embeddingsClient } from "@/modules/embeddings/embeddings-client";
import { formatBytes } from "@/modules/embeddings/format";
import {
  EMBEDDING_MODELS_KEY,
  EMBEDDINGS_READY_KEY,
  embeddingProgressQueryOptions,
} from "@/modules/embeddings/queries";
import { cn } from "@/lib/utils";
import { unwrapUnknownError } from "@repo/utils/errors";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Download, FolderOpen } from "lucide-react";
import { toast } from "sonner";
import { DeleteModelButton } from "./DeleteModelButton";

const invalidates = [EMBEDDING_MODELS_KEY, EMBEDDINGS_READY_KEY];

function fileName({ path }: { path: string }) {
  return path.split(/[\\/]/).pop() ?? path;
}

export function ModelRow({ model }: { model: EmbeddingModelStatus }) {
  const { data: progress } = useQuery(embeddingProgressQueryOptions);
  const download = useMutation({
    mutationFn: () => embeddingsClient.downloadModel({ id: model.id }),
    onError: (err: unknown) =>
      toast.error(`Could not download ${model.name}`, {
        description: unwrapUnknownError(err).message,
      }),
    meta: { invalidates },
  });
  const select = useMutation({
    mutationFn: () => embeddingsClient.selectModel({ id: model.id }),
    onError: (err: unknown) =>
      toast.error(`Could not switch to ${model.name}`, {
        description: unwrapUnknownError(err).message,
      }),
    meta: { invalidates },
  });
  const downloading =
    download.isPending ||
    (progress?.phase === "downloading" && progress.file === fileName({ path: model.path }));
  const percent =
    downloading && progress?.phase === "downloading" && progress.total > 0
      ? Math.round((progress.bytes / progress.total) * 100)
      : undefined;
  const size = model.downloaded
    ? `${formatBytes({ bytes: model.onDiskBytes || model.approxBytes })} on disk`
    : `${formatBytes({ bytes: model.approxBytes })} to download`;
  const sharedWith = model.sharedWith ?? [];
  // A downloaded model that isn't in use switches on a click anywhere.
  const switchable = model.downloaded && !model.active && !select.isPending;

  return (
    <li
      className={cn(
        "group flex items-center gap-4 rounded-lg border px-4 py-3 transition-colors",
        rowLook({ active: model.active, downloaded: model.downloaded }),
        switchable && "cursor-pointer",
      )}
      onClick={switchable ? () => select.mutate() : undefined}
      data-active={model.active}
      data-test={`embedding-model-${model.id}`}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <h3 className="text-sm font-medium">{model.name}</h3>
          {model.active ? (
            <span className="rounded-sm bg-primary/15 px-1.5 py-px text-[10px] font-medium tracking-wide text-primary uppercase">
              In use
            </span>
          ) : null}
          <span className="text-xs tabular-nums text-muted-foreground">
            {downloading && percent !== undefined ? `${percent}% downloaded` : size}
          </span>
        </div>
        <p className="text-sm text-muted-foreground">{model.description}</p>
        {sharedWith.length > 0 ? (
          <p className="text-xs text-muted-foreground">Also used by {sharedWith.join(", ")}</p>
        ) : null}
        {downloading ? (
          <Progress
            value={percent ?? 0}
            className={cn("mt-1.5 h-1", percent === undefined && "animate-pulse")}
          />
        ) : null}
      </div>
      {/* Clicks on the controls stay theirs: without stopPropagation a
          click on Delete would also bubble up and switch models. */}
      <div
        className="flex shrink-0 items-center gap-1"
        onClick={(event) => event.stopPropagation()}
      >
        {model.downloaded ? (
          <>
            <IconAction
              label="Show in folder"
              onClick={() => void embeddingsClient.revealModel({ id: model.id })}
              test={`embedding-model-folder-${model.id}`}
            >
              <FolderOpen className="size-4" aria-hidden />
            </IconAction>
            {model.removable ? <DeleteModelButton model={model} /> : null}
            <Switch
              className="ml-2"
              checked={model.active}
              disabled={select.isPending}
              // One model is always in use: turning another on switches to it,
              // turning the active one off does nothing.
              onCheckedChange={(checked) => {
                if (checked) select.mutate();
              }}
              aria-label={`Use ${model.name}`}
              data-test={`embedding-model-use-${model.id}`}
            />
          </>
        ) : (
          <Button
            variant="outline"
            size="sm"
            disabled={downloading}
            onClick={() => download.mutate()}
            data-test={`embedding-model-download-${model.id}`}
          >
            <Download className="size-4" aria-hidden />
            Download
          </Button>
        )}
      </div>
    </li>
  );
}

function rowLook({ active, downloaded }: { active: boolean; downloaded: boolean }) {
  if (active) return "border-primary/70 bg-primary/10 hover:border-primary";
  if (downloaded) {
    return "border-base-content/15 bg-base-200/60 hover:border-base-content/35 hover:bg-base-200";
  }
  return "border-dashed border-base-content/20 hover:border-base-content/40 hover:bg-base-200/40";
}

export function IconAction({
  label,
  onClick,
  test,
  children,
  disabled,
}: {
  label: string;
  onClick?: () => void;
  test: string;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          onClick={onClick}
          disabled={disabled}
          data-test={test}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
