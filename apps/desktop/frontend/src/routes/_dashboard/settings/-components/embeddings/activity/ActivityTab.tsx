/* Activity tab: what is running now (the same tasks as the status bar) and
   the indexer's recent passes. Both update live from Go's events. */
import { Progress } from "@/components/ui/progress";
import { useBackgroundTasks } from "@/modules/background-tasks/use-background-tasks";
import type { IndexRun } from "@/modules/embeddings/embeddings-client";
import { embeddingHistoryQueryOptions } from "@/modules/embeddings/queries";
import { getRelativeTimeString } from "@repo/utils/date-helpers";
import { useQuery } from "@tanstack/react-query";
import { formatDuration, runLabel } from "./run-format";

export function ActivityTab() {
  const tasks = useBackgroundTasks();
  const history = useQuery(embeddingHistoryQueryOptions);
  const runs = history.data ?? [];

  return (
    <section className="flex flex-col gap-6" data-test="embedding-activity">
      <div className="flex flex-col gap-2">
        <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Now</h3>
        {tasks.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Idle. Edits are indexed a few seconds after you make them.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {tasks.map((task) => (
              <li key={task.id} className="flex flex-col gap-1.5">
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
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Recent
        </h3>
        {runs.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing indexed since the app started.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-base-content/5 text-sm">
            {runs.map((run) => (
              <RunRow key={run.startedAt} run={run} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function RunRow({ run }: { run: IndexRun }) {
  const counts =
    run.embedded === run.total
      ? `${run.total} embedded`
      : `${run.embedded} of ${run.total} embedded`;
  return (
    <li className="flex items-baseline gap-3 py-1.5">
      <span className="min-w-0 flex-1 truncate">{runLabel({ reason: run.reason })}</span>
      {run.error ? (
        <span className="max-w-1/2 truncate text-xs text-error" title={run.error}>
          {run.error}
        </span>
      ) : (
        <span className="text-xs tabular-nums text-muted-foreground">
          {counts} · {formatDuration({ ms: run.finishedAt - run.startedAt })}
        </span>
      )}
      <span className="w-28 shrink-0 text-right text-xs text-muted-foreground">
        {getRelativeTimeString(run.finishedAt)}
      </span>
    </li>
  );
}
