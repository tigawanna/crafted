/* Status bar slot for work the app does on its own (model downloads, index
   passes): a spinner and one line while something runs, a warning when it
   failed, nothing at all when idle. Clicking opens the list; Settings →
   Embeddings → Activity has the history. */
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import type { BackgroundTask } from "@/modules/background-tasks/background-tasks";
import { useBackgroundTasks } from "@/modules/background-tasks/use-background-tasks";
import { Link } from "@tanstack/react-router";
import { CircleAlert, LoaderCircle } from "lucide-react";

export function BackgroundTasksItem({ itemClass }: { itemClass: string }) {
  const tasks = useBackgroundTasks();
  const lead = tasks[0];
  if (!lead) return null;
  const more = tasks.length > 1 ? ` +${tasks.length - 1}` : "";
  const label = lead.percent === undefined ? lead.title : `${lead.title} ${lead.percent}%`;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className={itemClass} data-test="desktop-status-tasks">
          {lead.state === "failed" ? (
            <CircleAlert className="size-3 text-warning" aria-hidden />
          ) : (
            <LoaderCircle className="size-3 animate-spin" aria-hidden />
          )}
          <span className="max-w-64 truncate">
            {label}
            {more}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        className="w-80 p-0"
        data-test="desktop-tasks-popover"
      >
        <ul className="flex flex-col divide-y divide-base-content/10">
          {tasks.map((task) => (
            <TaskRow key={task.id} task={task} />
          ))}
        </ul>
        <Link
          to="/settings"
          hash="embedding-activity"
          className="block border-t border-base-content/10 px-3 py-2 text-xs text-muted-foreground hover:bg-base-content/5 hover:text-base-content"
        >
          Show activity
        </Link>
      </PopoverContent>
    </Popover>
  );
}

function TaskRow({ task }: { task: BackgroundTask }) {
  return (
    <li className="flex flex-col gap-1.5 px-3 py-2.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="truncate font-medium">{task.title}</span>
        {task.percent === undefined ? null : (
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
            {task.percent}%
          </span>
        )}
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
