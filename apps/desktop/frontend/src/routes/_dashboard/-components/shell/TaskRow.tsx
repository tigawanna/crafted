/* One row of the status bar's task popover: title, progress, and a stop
   button for a download (an index pass is stopped from the footer, next to
   Pause, so the two index controls sit together). */
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { BackgroundTask } from "@/modules/background-tasks/background-tasks";
import { embeddingsClient } from "@/modules/embeddings/embeddings-client";
import { X } from "lucide-react";

export function TaskRow({ task }: { task: BackgroundTask }) {
  const cancellable = task.state === "running" && task.kind === "download";
  return (
    <li className="flex flex-col gap-1.5 px-3 py-2.5" data-test={`desktop-task-${task.id}`}>
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="truncate font-medium">{task.title}</span>
        <span className="flex shrink-0 items-center gap-1">
          {task.percent === undefined ? null : (
            <span className="text-xs tabular-nums text-muted-foreground">{task.percent}%</span>
          )}
          {cancellable ? (
            <Button
              variant="ghost"
              size="icon"
              className="size-6"
              aria-label="Cancel download"
              title="Cancel download"
              onClick={() => void embeddingsClient.cancelDownload()}
            >
              <X className="size-3.5" aria-hidden />
            </Button>
          ) : null}
        </span>
      </div>
      <p
        className={
          task.state === "failed" ? "text-xs text-error" : "truncate text-xs text-muted-foreground"
        }
      >
        {task.detail}
      </p>
      {task.state === "running" ? (
        <Progress
          value={task.percent ?? 0}
          className={task.percent === undefined ? "h-1 animate-pulse" : "h-1"}
        />
      ) : null}
    </li>
  );
}
