/* The top of Activity: what is running now, with Stop/Pause/Resume and
   Re-index beside it. When embedding is switched off it says so, with the
   switch right there to turn it back on.

   Heights stay put while work starts and stops, so the gauges below never
   jump: Re-index is disabled rather than removed during a pass, every task
   line is one fixed height, and the idle line is as tall as a task line. */
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { BackgroundTask } from "@/modules/background-tasks/background-tasks";
import { EmbeddingSwitch } from "@/modules/embeddings/controls/EmbeddingSwitch";
import { embeddingsClient, type IndexStatus } from "@/modules/embeddings/embeddings-client";
import { useMutation } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { IndexingControls } from "../../../-components/indexing-controls/IndexingControls";
import { Heading } from "./Heading";

export function NowSection({
  status,
  tasks,
}: {
  status: IndexStatus | undefined;
  tasks: BackgroundTask[];
}) {
  const reindex = useMutation({ mutationFn: () => embeddingsClient.reindex() });
  if (status?.disabled) {
    return (
      <div className="flex flex-col gap-2" data-test="embedding-now">
        <Heading>Now</Heading>
        <EmbeddingSwitch />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2" data-test="embedding-now">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading>Now</Heading>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            disabled={status?.running === true}
            onClick={() => reindex.mutate()}
            data-test="embedding-reindex"
          >
            <RefreshCw className="size-4" aria-hidden />
            Re-index
          </Button>
          <IndexingControls status={status} />
        </div>
      </div>
      {tasks.length === 0 ? (
        <p className={`flex items-center text-sm text-muted-foreground ${taskLineHeight}`}>
          Idle. Edits are indexed a few seconds after you make them.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {tasks.map((task) => (
            <TaskLine key={task.id} task={task} />
          ))}
        </ul>
      )}
    </div>
  );
}

function TaskLine({ task }: { task: BackgroundTask }) {
  return (
    <li
      className={`flex flex-col justify-center gap-1.5 rounded-md bg-primary/5 ring-1 ring-primary/30 ring-inset px-3 ${taskLineHeight}`}
      role="status"
    >
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 truncate font-medium">{task.title}</span>
        <span
          className={
            task.state === "failed"
              ? "shrink-0 text-xs text-error"
              : "shrink-0 text-xs tabular-nums text-muted-foreground"
          }
        >
          {task.detail}
        </span>
      </div>
      {/* The bar keeps its slot when not running, so the line keeps its height. */}
      <Progress
        value={task.percent ?? 0}
        aria-hidden={task.state !== "running"}
        className={progressClass(task)}
      />
    </li>
  );
}

/** Every task line, and the idle line, is this tall. */
const taskLineHeight = "h-12";

function progressClass(task: BackgroundTask) {
  if (task.state !== "running") return "invisible h-1";
  return task.percent === undefined ? "h-1 animate-pulse" : "h-1";
}
