/* React Query keys and options for the status bar's CPU/RAM item and
   Settings → Performance. Live samples arrive through useTelemetryLive. */
import { queryOptions } from "@tanstack/react-query";
import { telemetryClient } from "./telemetry-client";

export const TELEMETRY_RECENT_KEY = ["telemetry", "recent"];
export const TELEMETRY_SETTINGS_KEY = ["telemetry", "settings"];
export const TELEMETRY_SPIKES_KEY = ["telemetry", "spikes"];
export const TELEMETRY_HISTORY_KEY = ["telemetry", "history"];
export const TELEMETRY_AGENT_KEY = ["telemetry", "agent-health"];

/** The last 10 minutes of 2 s samples; the live hook appends to this cache. */
export const recentSamplesQueryOptions = queryOptions({
  queryKey: TELEMETRY_RECENT_KEY,
  queryFn: () => telemetryClient.recent(),
  staleTime: Number.POSITIVE_INFINITY,
});

export const telemetrySettingsQueryOptions = queryOptions({
  queryKey: TELEMETRY_SETTINGS_KEY,
  queryFn: () => telemetryClient.settings(),
});

export const spikesQueryOptions = queryOptions({
  queryKey: TELEMETRY_SPIKES_KEY,
  queryFn: () => telemetryClient.spikes(),
});

export function historyQueryOptions({ hours }: { hours: number }) {
  return queryOptions({
    queryKey: [...TELEMETRY_HISTORY_KEY, hours],
    queryFn: () => telemetryClient.history({ hours }),
    refetchInterval: 60_000,
  });
}

export function agentHealthQueryOptions({ days }: { days: number }) {
  return queryOptions({
    queryKey: [...TELEMETRY_AGENT_KEY, days],
    queryFn: () => telemetryClient.agentHealth({ days }),
  });
}

/** Whole-machine load for the Embeddings widgets and Settings → Performance.
    Polled only while a component using it is mounted. */
export const machineLoadQueryOptions = queryOptions({
  queryKey: ["telemetry", "machine"],
  queryFn: () => telemetryClient.machine(),
  refetchInterval: 2000,
});
