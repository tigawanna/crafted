import { toggleAttachedTool } from "@repo/ai-chat/tools/inspector/attached-tools";
import { inspectPageTools, type InspectedTool } from "@repo/ai-chat/tools/inspector/tool-info";
import { toolHints } from "@repo/ai-chat/tools/inspector/tool-hints";
import { clearToolRuns } from "@repo/ai-chat/tools/inspector/trace-store";
import type { PageToolPack } from "@repo/isomorphic/agentic/page-assistant-packs";
import type { DashboardToolContext } from "@repo/ai-chat/tools/tool-context";
import { Button } from "../../../ui/button";
import { cn } from "../../../lib/utils";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { CopyButton } from "./CopyButton";
import { ToolDetail } from "./ToolDetail";
import { hintsText } from "./ToolHintList";
import { ToolListItem } from "./ToolListItem";
import { ToolRunList } from "./ToolRunList";
import { useAttachedTools, useToolRuns } from "./use-inspector-store";

type View = "tools" | "calls";

/**
 * Dev-only tool inspector body (shown in a modal): the tools the model gets
 * on this page beside the selected tool's detail, or a log of every call.
 */
export function ToolInspector({
  pack,
  context,
  onAttach,
}: {
  pack: PageToolPack;
  context: DashboardToolContext;
  /** Called after a tool is attached, so the host can prompt the model to use it. */
  onAttach: (input: { name: string }) => void;
}) {
  const [view, setView] = useState<View>("tools");
  const [selected, setSelected] = useState<string | null>(null);
  const runs = useToolRuns();
  const attached = useAttachedTools();
  const { page, others } = inspectPageTools({ pack, attached });
  const all = [...page, ...others];
  // The first page tool until one is picked, so the detail is never empty.
  const current = all.find((tool) => tool.name === selected) ?? page[0] ?? null;
  const runsFor = (name: string) => runs.filter((run) => run.tool === name);
  const hintsFor = (tool: InspectedTool) => toolHints({ tool, runs: runsFor(tool.name) });
  const pageHintsText = page
    .map((tool) => ({ tool, hints: hintsFor(tool) }))
    .filter(({ hints }) => hints.length > 0)
    .map(({ tool, hints }) => hintsText({ toolName: tool.name, hints }))
    .join("\n\n");

  function toggleAttach({ name }: { name: string }) {
    const attaching = !attached.includes(name);
    toggleAttachedTool({ name });
    if (attaching) onAttach({ name });
  }

  function renderItem(tool: InspectedTool) {
    return (
      <div key={tool.name} className={cn(tool.name === current?.name && "bg-primary/10")}>
        <ToolListItem
          tool={tool}
          hints={hintsFor(tool)}
          runCount={runsFor(tool.name).length}
          attached={attached.includes(tool.name)}
          onSelect={() => setSelected(tool.name)}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-test="tool-inspector">
      <div className="flex shrink-0 items-center gap-1.5 border-b border-border/60 px-4 py-2">
        {(["tools", "calls"] as const).map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => setView(option)}
            className={cn(
              "rounded px-2 py-0.5 text-xs",
              view === option ? "bg-primary/12 text-primary" : "text-muted-foreground",
            )}
            data-test={`tool-inspector-view-${option}`}
          >
            {option === "tools" ? `Tools (${page.length})` : `Calls (${runs.length})`}
          </button>
        ))}
        <span className="ml-auto" />
        {view === "tools" && pageHintsText ? (
          <CopyButton
            text={pageHintsText}
            label="Copy page hints"
            title="Copy the hints for every tool on this page"
          />
        ) : null}
        {view === "calls" ? (
          <Button type="button" size="xs" variant="ghost" onClick={clearToolRuns}>
            <Trash2 />
            Clear
          </Button>
        ) : null}
      </div>

      {view === "calls" ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <ToolRunList
            runs={runs}
            showTool
            empty="No tool calls yet. Ask the assistant something, or run a tool by hand."
          />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 max-md:flex-col">
          <nav
            className="min-h-0 shrink-0 divide-y divide-border/40 overflow-y-auto border-border/60 max-md:max-h-[35%] max-md:border-b md:w-72 md:border-r"
            aria-label="Tools"
          >
            <p className="px-3 py-2 text-[0.7rem] text-muted-foreground">
              Sent to the model on this page:
            </p>
            {page.map(renderItem)}
            <p className="px-3 py-2 text-[0.7rem] text-muted-foreground">
              Other pages' tools (attach one to send it here too):
            </p>
            {others.map(renderItem)}
          </nav>
          <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto">
            {current ? (
              <ToolDetail
                tool={current}
                hints={hintsFor(current)}
                runs={runsFor(current.name)}
                attached={attached.includes(current.name)}
                context={context}
                onToggleAttach={() => toggleAttach({ name: current.name })}
              />
            ) : (
              <p className="p-4 text-xs text-muted-foreground">No tools on this page.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
