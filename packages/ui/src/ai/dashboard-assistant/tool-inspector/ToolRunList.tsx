import type { ToolRun } from "@repo/ai-chat/tools/inspector/trace-store";
import { cn } from "../../../lib/utils";
import { ChevronDown } from "lucide-react";
import { JsonBlock, formatChars } from "./JsonBlock";

function RunStatus({ run }: { run: ToolRun }) {
  if (run.durationMs === undefined) {
    return <span className="text-info">running…</span>;
  }
  return (
    <span className={cn(run.ok ? "text-success" : "text-error")}>
      {run.ok ? "ok" : "error"} · {run.durationMs} ms
    </span>
  );
}

/** One recorded run: who started it, how it went, and its raw input and output. */
export function ToolRunItem({
  run,
  showTool,
  defaultOpen,
}: {
  run: ToolRun;
  showTool: boolean;
  defaultOpen?: boolean;
}) {
  return (
    <details
      className="group min-w-0 rounded-md border border-border/60 bg-base-100 text-xs"
      open={defaultOpen}
      data-test="tool-inspector-run"
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 px-2 py-1.5 marker:hidden">
        <span
          className={cn(
            "rounded px-1.5 py-0.5 text-[0.65rem] font-medium uppercase",
            run.source === "model" ? "bg-primary/12 text-primary" : "bg-base-200",
          )}
        >
          {run.source}
        </span>
        {showTool ? <span className="truncate font-mono">{run.tool}</span> : null}
        <span className="ml-auto shrink-0 tabular-nums">
          <RunStatus run={run} />
          {run.outputChars ? (
            <span className="text-muted-foreground">
              {" "}
              · {formatChars({ chars: run.outputChars })}
            </span>
          ) : null}
        </span>
        <ChevronDown className="size-3.5 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div className="grid min-w-0 gap-2 border-t border-border/50 p-2">
        <p className="text-[0.68rem] text-muted-foreground">
          {new Date(run.startedAt).toLocaleTimeString()} · {run.id}
        </p>
        <JsonBlock label="Arguments" value={run.args} />
        {run.error ? (
          <p className="rounded-md bg-error/10 p-2 [overflow-wrap:anywhere] text-error">
            {run.error}
          </p>
        ) : null}
        {run.result !== undefined ? <JsonBlock label="Result" value={run.result} /> : null}
      </div>
    </details>
  );
}

export function ToolRunList({
  runs,
  showTool,
  empty,
}: {
  runs: ReadonlyArray<ToolRun>;
  showTool: boolean;
  empty: string;
}) {
  if (runs.length === 0) return <p className="text-xs text-muted-foreground">{empty}</p>;
  return (
    <div className="grid gap-1.5">
      {runs.map((run) => (
        <ToolRunItem key={`${run.id}-${run.startedAt}`} run={run} showTool={showTool} />
      ))}
    </div>
  );
}
