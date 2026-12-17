import type { InspectedTool } from "@repo/ai-chat/tools/inspector/tool-info";
import type { ToolHint } from "@repo/ai-chat/tools/inspector/tool-hints";
import { cn } from "../../../lib/utils";
import { ChevronRight } from "lucide-react";

function Flag({ children, tone }: { children: string; tone?: "primary" | "warning" }) {
  return (
    <span
      className={cn(
        "rounded px-1 py-px text-[0.62rem] font-medium",
        tone === "primary" && "bg-primary/12 text-primary",
        tone === "warning" && "bg-warning/15 text-warning",
        !tone && "bg-base-200 text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

/** One row in the inspector's tool list: name, flags and how many hints it has. */
export function ToolListItem({
  tool,
  hints,
  runCount,
  attached,
  onSelect,
}: {
  tool: InspectedTool;
  hints: ReadonlyArray<ToolHint>;
  runCount: number;
  attached: boolean;
  onSelect: () => void;
}) {
  const warnings = hints.filter((hint) => hint.level === "warn").length;
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-base-200/70"
      data-test="tool-inspector-tool"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate font-mono text-xs font-medium">{tool.name}</span>
        <span className="mt-0.5 flex flex-wrap gap-1">
          {attached ? <Flag tone="primary">attached</Flag> : null}
          {tool.readOnly ? <Flag>read-only</Flag> : <Flag tone="warning">writes</Flag>}
          {tool.needsApproval ? <Flag>approval</Flag> : null}
          {tool.lazy ? <Flag>lazy</Flag> : null}
          {tool.executor?.execute ? null : <Flag>no executor</Flag>}
          {runCount > 0 ? <Flag>{`${runCount} runs`}</Flag> : null}
        </span>
      </span>
      {warnings > 0 ? (
        <span className="shrink-0 rounded-full bg-warning/15 px-1.5 text-[0.65rem] font-semibold text-warning">
          {warnings}
        </span>
      ) : null}
      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
    </button>
  );
}
