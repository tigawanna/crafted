/* The top of Activity: what is running now, with Stop/Pause/Resume and
   Re-index beside it. When embedding is switched off it says so, with the
   switch right there to turn it back on. */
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
          {status?.running ? null : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => reindex.mutate()}
              data-test="embedding-reindex"
            >
              <RefreshCw className="size-4" aria-hidden />
              Re-index
            </Button>
          )}
          <IndexingControls status={status} />
        </div>
      </div>
      {tasks.length === 0 ? (
        <p className="text-sm text-muted-foreground">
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
      className="flex flex-col gap-1.5 rounded-md bg-primary/5 ring-1 ring-primary/30 ring-inset px-3 py-2"
      role="status"
    >
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">{task.title}</span>
        <span
          className={
            task.state === "failed"
              ? "text-xs text-error"
              : "text-xs tabular-nums text-muted-foreground"
          }
        >
          {task.detail}
        </span>
      </div>
      {task.state === "running" ? (
        <Progress
          value={task.percent ?? 0}
          className={task.percent === undefined ? "h-1 animate-pulse" : "h-1"}
        />
      ) : null}
    </li>
  );
}
