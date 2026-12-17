/**
 * The process-wide trace sink. The chat connections are built deep inside
 * shared hooks, so the host app registers its sink once at startup instead
 * of threading it through every connection.
 */
import type { AgentTraceSink } from "./types.ts";

let current: AgentTraceSink | undefined;

export function setAgentTraceSink({ sink }: { sink: AgentTraceSink | undefined }) {
  current = sink;
}

export function getAgentTraceSink(): AgentTraceSink | undefined {
  return current;
}
