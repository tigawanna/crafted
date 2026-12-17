/* Which assistant tools fail or run slow, from the traces the agent loop
   records (packages/ai-chat agent trace middleware). The full traces are
   JSONL files; the button opens their folder. */
import { Button } from "@/components/ui/button";
import { agentHealthQueryOptions } from "@/modules/telemetry/queries";
import { telemetryClient, type ToolHealth } from "@/modules/telemetry/telemetry-client";
import { getRelativeTimeString } from "@repo/utils/date-helpers";
import { useQuery } from "@tanstack/react-query";
import { FolderOpen } from "lucide-react";
import { SettingsCard } from "../SettingsCard";

const DAYS = 7;

export function AgentHealthCard() {
  const { data: health } = useQuery(agentHealthQueryOptions({ days: DAYS }));
  const tools = health?.tools ?? [];
  return (
    <SettingsCard
      id="performance-agent"
      title="Assistant tools"
      description={`Tool calls from assistant runs in the last ${DAYS} days, most failures first.`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" data-test="perf-agent-summary">
          {health && health.runs > 0
            ? `${health.runs} runs · ${health.errors} failed · ${health.aborted} stopped · ${Math.round(health.avgDurationMs / 1000)}s average`
            : "No assistant runs recorded yet."}
        </p>
        <Button variant="outline" size="sm" onClick={() => void telemetryClient.revealAgentRuns()}>
          <FolderOpen className="size-4" aria-hidden />
          Open traces folder
        </Button>
      </div>
      {tools.length > 0 ? (
        <table className="w-full text-sm" data-test="perf-agent-tools">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="py-1 font-normal">Tool</th>
              <th className="py-1 text-right font-normal">Calls</th>
              <th className="py-1 text-right font-normal">Failed</th>
              <th className="py-1 text-right font-normal">Avg</th>
              <th className="py-1 text-right font-normal">Max</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-base-content/5">
            {tools.map((tool) => (
              <ToolRow key={tool.tool} tool={tool} />
            ))}
          </tbody>
        </table>
      ) : null}
    </SettingsCard>
  );
}

function ToolRow({ tool }: { tool: ToolHealth }) {
  return (
    <>
      <tr>
        <td className="py-1.5 font-mono text-xs">{tool.tool}</td>
        <td className="py-1.5 text-right tabular-nums">{tool.calls}</td>
        <td
          className={
            tool.errors > 0
              ? "py-1.5 text-right text-error tabular-nums"
              : "py-1.5 text-right tabular-nums"
          }
        >
          {tool.errors}
        </td>
        <td className="py-1.5 text-right tabular-nums">{Math.round(tool.avgMs)} ms</td>
        <td className="py-1.5 text-right tabular-nums">{tool.maxMs} ms</td>
      </tr>
      {tool.lastError ? (
        <tr>
          <td colSpan={5} className="pb-2 text-xs text-muted-foreground">
            Last error {getRelativeTimeString(tool.lastErrorAt)}: {tool.lastError}
          </td>
        </tr>
      ) : null}
    </>
  );
}
