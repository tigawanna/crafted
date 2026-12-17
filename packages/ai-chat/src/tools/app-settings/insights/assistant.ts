import type { AppStatusReport } from "@repo/isomorphic/agentic/tool-schemas/settings/index";
import type { AssistantRaw } from "../provider.ts";
import { formatMs, plural } from "./format.ts";

const FAILING_SHARE = 0.2;
const MIN_CALLS = 3;
const SLOW_MS = 3000;
const ERROR_CHARS = 160;

export function assistantReport({
  raw,
  days,
}: {
  raw: AssistantRaw;
  days: number;
}): AppStatusReport {
  const summary = [
    `${plural({ count: raw.runs, one: "assistant run", many: "assistant runs" })} in ${plural({ count: days, one: "day", many: "days" })}; ${raw.errors} ended in an error, ${raw.aborted} were stopped.`,
  ];
  if (raw.runs > 0) summary.push(`A run takes ${formatMs({ ms: raw.avgDurationMs })} on average.`);
  const slowest = [...raw.tools].sort((a, b) => b.avgMs - a.avgMs).slice(0, 3);
  if (slowest.length > 0) {
    summary.push(
      `Slowest tools: ${slowest.map((tool) => `${tool.tool} ${formatMs({ ms: tool.avgMs })}`).join(", ")}.`,
    );
  }

  const issues: string[] = [];
  const failing = raw.tools
    .filter((tool) => tool.calls >= MIN_CALLS && tool.errors / tool.calls >= FAILING_SHARE)
    .sort((a, b) => b.errors / b.calls - a.errors / a.calls);
  for (const tool of failing) {
    const last = tool.lastError ? ` Last: ${tool.lastError.slice(0, ERROR_CHARS)}` : "";
    issues.push(`${tool.tool} failed ${tool.errors} of ${tool.calls} calls.${last}`);
  }
  for (const tool of raw.tools.filter((entry) => entry.avgMs > SLOW_MS)) {
    issues.push(`${tool.tool} is slow: ${formatMs({ ms: tool.avgMs })} on average.`);
  }

  return {
    area: "assistant",
    summary,
    issues,
    facts: {
      runs: raw.runs,
      errors: raw.errors,
      aborted: raw.aborted,
      avgDurationMs: Math.round(raw.avgDurationMs),
      toolsUsed: raw.tools.length,
      toolCalls: raw.tools.reduce((sum, tool) => sum + tool.calls, 0),
      toolErrors: raw.tools.reduce((sum, tool) => sum + tool.errors, 0),
    },
  };
}
