/* Status bar slot for work the app does on its own (model downloads, index
   passes): a spinner and one line while something runs, a pause icon while
   indexing is held, a warning when it failed, nothing at all when idle.
   Clicking opens the list, where each task can be stopped and indexing
   paused; Settings → Embeddings has the full story. */
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { BackgroundTask } from "@/modules/background-tasks/background-tasks";
import { useBackgroundTasks } from "@/modules/background-tasks/use-background-tasks";
import { embeddingsClient } from "@/modules/embeddings/embeddings-client";
import { Link } from "@tanstack/react-router";
import { CircleAlert, LoaderCircle, Pause, Square } from "lucide-react";
import { useState } from "react";
import { IndexingControls } from "../indexing-controls/IndexingControls";
import { useQuery } from "@tanstack/react-query";
import { embeddingIndexQueryOptions } from "@/modules/embeddings/queries";
import { TaskRow } from "./TaskRow";

function LeadIcon({ task }: { task: BackgroundTask }) {
  if (task.state === "failed") return <CircleAlert className="size-3 text-warning" aria-hidden />;
  if (task.state === "paused") return <Pause className="size-3" aria-hidden />;
  return <LoaderCircle className="size-3 animate-spin" aria-hidden />;
}

/** Stops every running task at once: the download and the index pass. */
function stopAll({ tasks }: { tasks: BackgroundTask[] }) {
  for (const task of tasks) {
    if (task.state !== "running") continue;
    if (task.kind === "download") void embeddingsClient.cancelDownload();
    else void embeddingsClient.cancelIndexing();
  }
}

export function BackgroundTasksItem({ itemClass }: { itemClass: string }) {
  const tasks = useBackgroundTasks();
  const { data: index } = useQuery(embeddingIndexQueryOptions);
  const [open, setOpen] = useState(false);
  const lead = tasks[0];
  if (!lead) return null;
  const running = tasks.filter((task) => task.state === "running");
  const more = tasks.length > 1 ? ` +${tasks.length - 1}` : "";
  const label = lead.percent === undefined ? lead.title : `${lead.title} ${lead.percent}%`;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={itemClass} data-test="desktop-status-tasks">
          <LeadIcon task={lead} />
          <span className="max-w-64 truncate">
            {label}
            {more}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        className="w-96 p-0"
        data-test="desktop-tasks-popover"
      >
        <div className="flex items-center justify-between border-b border-base-content/10 px-3 py-2">
          <span className="text-xs font-medium text-muted-foreground">Background work</span>
          {running.length > 1 ? (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => stopAll({ tasks })}
              data-test="desktop-tasks-stop-all"
            >
              <Square className="size-3" aria-hidden />
              Stop all
            </Button>
          ) : null}
        </div>
        <ul className="flex flex-col divide-y divide-base-content/10">
          {tasks.map((task) => (
            <TaskRow key={task.id} task={task} />
          ))}
        </ul>
        <div className="flex items-center justify-between gap-2 border-t border-base-content/10 px-3 py-2">
          <Link
            to="/embeddings"
            search={{ tab: "activity" }}
            className="text-xs text-muted-foreground hover:text-base-content"
            onClick={() => setOpen(false)}
          >
            Show activity
          </Link>
          <IndexingControls status={index} size="xs" />
        </div>
      </PopoverContent>
    </Popover>
  );
}
