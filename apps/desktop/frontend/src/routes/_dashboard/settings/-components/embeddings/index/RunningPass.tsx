/* The pass in progress, above the coverage table: why it runs, how far it
   got, and a bar. Stop and Pause sit in the header beside it. */
import { Progress } from "@/components/ui/progress";
import type { IndexStatus } from "@/modules/embeddings/embeddings-client";
import { backgroundTasks } from "@/modules/background-tasks/background-tasks";

export function RunningPass({ status }: { status: IndexStatus | undefined }) {
  // Reuse the status bar's wording, so the two never describe it differently.
  const [task] = backgroundTasks({ progress: undefined, index: status });
  if (!task || task.state !== "running") return null;
  return (
    <div
      className="flex flex-col gap-1.5 rounded-md border border-primary/30 bg-primary/5 px-3 py-2"
      role="status"
      data-test="embedding-running-pass"
    >
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">{task.title}</span>
        <span className="text-xs tabular-nums text-muted-foreground">{task.detail}</span>
      </div>
      <Progress value={task.percent ?? 0} className="h-1" />
    </div>
  );
}
