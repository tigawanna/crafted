import type { InspectedTool } from "@repo/ai-chat/tools/inspector/tool-info";
import type { ToolHint } from "@repo/ai-chat/tools/inspector/tool-hints";
import type { ToolRun } from "@repo/ai-chat/tools/inspector/trace-store";
import type { DashboardToolContext } from "@repo/ai-chat/tools/tool-context";
import { Button } from "../../../ui/button";
import { Link2, Link2Off } from "lucide-react";
import type { ReactNode } from "react";
import { JsonBlock } from "./JsonBlock";
import { ToolHintList } from "./ToolHintList";
import { ToolRunList } from "./ToolRunList";
import { ToolRunner } from "./ToolRunner";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid min-w-0 gap-1.5">
      <h4 className="text-[0.7rem] font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </h4>
      {children}
    </section>
  );
}

/** Everything about one tool: how the model sees it, hints, a runner and its recent runs. */
export function ToolDetail({
  tool,
  hints,
  runs,
  attached,
  context,
  onToggleAttach,
}: {
  tool: InspectedTool;
  hints: ReadonlyArray<ToolHint>;
  runs: ReadonlyArray<ToolRun>;
  attached: boolean;
  context: DashboardToolContext;
  onToggleAttach: () => void;
}) {
  return (
    <div
      className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 p-3"
      data-test="tool-inspector-detail"
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-sm font-semibold break-all">{tool.name}</p>
          {tool.title ? <p className="text-xs text-muted-foreground">{tool.title}</p> : null}
        </div>
        <Button
          type="button"
          size="xs"
          variant={attached ? "secondary" : "outline"}
          onClick={onToggleAttach}
          data-test="tool-inspector-attach"
        >
          {attached ? <Link2Off /> : <Link2 />}
          {attached ? "Detach" : "Attach to chat"}
        </Button>
      </div>
      {attached ? (
        <p className="-mt-2 text-[0.7rem] text-muted-foreground">
          Attached: sent to the model on every page, and its calls show here with timing. Ask for it
          in the chat.
        </p>
      ) : null}
      <Section title="Improve">
        <ToolHintList toolName={tool.name} hints={hints} />
      </Section>
      <Section title="Description (what the model reads)">
        <p className="text-xs leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
          {tool.description}
        </p>
      </Section>
      <Section title="Run by hand">
        <ToolRunner key={tool.name} tool={tool} context={context} />
      </Section>
      <Section title="Schemas">
        <details className="text-xs">
          <summary className="cursor-pointer text-muted-foreground">Input JSON Schema</summary>
          <div className="mt-1.5">
            <JsonBlock label="input" value={tool.inputSchema} />
          </div>
        </details>
        <details className="text-xs">
          <summary className="cursor-pointer text-muted-foreground">Output JSON Schema</summary>
          <div className="mt-1.5">
            <JsonBlock label="output" value={tool.outputSchema} />
          </div>
        </details>
      </Section>
      <Section title={`Recent runs (${runs.length})`}>
        <ToolRunList runs={runs} showTool={false} empty="No runs yet in this session." />
      </Section>
    </div>
  );
}
