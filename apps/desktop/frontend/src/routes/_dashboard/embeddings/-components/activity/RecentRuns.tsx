/* The indexer's recent passes, newest first; they update live from Go. */
import type { IndexRun } from "@/modules/embeddings/embeddings-client";
import { embeddingHistoryQueryOptions } from "@/modules/embeddings/queries";
import { getRelativeTimeString } from "@repo/utils/date-helpers";
import { useQuery } from "@tanstack/react-query";
import { Heading } from "./Heading";
import { formatDuration, runLabel } from "./run-format";

export function RecentRuns() {
  const history = useQuery(embeddingHistoryQueryOptions);
  const runs = history.data ?? [];
  return (
    <div className="flex flex-col gap-2">
      <Heading>Recent</Heading>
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
