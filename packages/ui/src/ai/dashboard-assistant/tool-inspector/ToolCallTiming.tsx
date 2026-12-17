import { cn } from "../../../lib/utils";
import { Timer } from "lucide-react";
import { formatChars } from "./JsonBlock";
import { useToolRun } from "./use-inspector-store";

/**
 * Dev-only line under a chat tool call: how long the page took to run it and
 * how much it sent back, from the inspector's trace store.
 */
export function ToolCallTiming({ toolCallId }: { toolCallId: string }) {
  const run = useToolRun({ toolCallId });
  if (!run) return null;
  const pending = run.durationMs === undefined;
  return (
    <p
      className={cn(
        "flex items-center gap-1 pl-5 text-[0.65rem] tabular-nums",
        run.ok === false ? "text-error" : "text-muted-foreground",
      )}
      data-test="tool-call-timing"
    >
      <Timer className="size-3" aria-hidden />
      {pending ? "running…" : `${run.durationMs} ms`}
      {run.outputChars ? ` · ${formatChars({ chars: run.outputChars })}` : ""}
      {run.error ? ` · ${run.error}` : ""}
    </p>
  );
}
