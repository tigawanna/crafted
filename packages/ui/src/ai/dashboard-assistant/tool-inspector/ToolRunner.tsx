import { runToolByHand } from "@repo/ai-chat/tools/inspector/run-tool";
import { seedToolInput } from "@repo/ai-chat/tools/inspector/seed-input";
import type { InspectedTool } from "@repo/ai-chat/tools/inspector/tool-info";
import type { ToolRun } from "@repo/ai-chat/tools/inspector/trace-store";
import type { DashboardToolContext } from "@repo/ai-chat/tools/tool-context";
import { Button } from "../../../ui/button";
import { Textarea } from "../../../ui/textarea";
import { Play, RotateCcw } from "lucide-react";
import { useState } from "react";
import { ToolRunItem } from "./ToolRunList";

/**
 * Runs one tool by hand with the chat's live tool context. Key it by tool
 * name so switching tools reseeds the input.
 */
export function ToolRunner({
  tool,
  context,
}: {
  tool: InspectedTool;
  context: DashboardToolContext;
}) {
  const [inputText, setInputText] = useState(() => seedToolInput({ schema: tool.inputSchema }));
  const [running, setRunning] = useState(false);
  const [lastRun, setLastRun] = useState<ToolRun | null>(null);
  const writes = !tool.readOnly;

  async function run() {
    setRunning(true);
    try {
      setLastRun(await runToolByHand({ tool, inputText, context }));
    } finally {
      setRunning(false);
    }
  }

  if (!tool.executor?.execute) {
    return (
      <p className="text-xs text-muted-foreground">
        No page-side executor: the chat answers this tool itself (for example by asking the user).
      </p>
    );
  }

  return (
    <div className="grid min-w-0 gap-2">
      <Textarea
        value={inputText}
        onChange={(event) => setInputText(event.target.value)}
        spellCheck={false}
        rows={Math.min(10, Math.max(3, inputText.split("\n").length))}
        className="font-mono text-xs"
        aria-label={`Input for ${tool.name}`}
        data-test="tool-inspector-input"
      />
      {writes ? (
        <p className="text-[0.7rem] text-warning">
          Not marked read-only: running it may change your data
          {tool.needsApproval ? ", and here it skips the approval step" : ""}.
        </p>
      ) : null}
      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          onClick={() => void run()}
          disabled={running}
          data-test="tool-inspector-run-button"
        >
          <Play className="size-3.5" />
          {running ? "Running…" : "Run"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setInputText(seedToolInput({ schema: tool.inputSchema }))}
          data-test="tool-inspector-reset-input"
        >
          <RotateCcw className="size-3.5" />
          Reset input
        </Button>
      </div>
      {lastRun ? <ToolRunItem key={lastRun.id} run={lastRun} showTool={false} defaultOpen /> : null}
    </div>
  );
}
