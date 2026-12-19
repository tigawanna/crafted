/* Typed client over the Go telemetry bindings (internal/telemetry/service.go):
   live CPU/RAM samples, per-minute history, spikes, settings and agent run
   traces. Null slices from Go become []. */
import { Events } from "@wailsio/runtime";
import { TelemetrySample, TelemetrySpike } from "../../../bindings/events";
import type {
  AgentRun,
  Sample,
  Settings,
  Spike,
} from "../../../bindings/github.com/tigawanna/crafted/apps/desktop/internal/telemetry/models";
import * as Telemetry from "../../../bindings/github.com/tigawanna/crafted/apps/desktop/internal/telemetry/service";

export type {
  AgentHealth,
  GPULoad,
  MachineLoad,
  AgentRun,
  AgentToolCall,
  MinuteStats,
  Sample,
  Settings as TelemetrySettings,
  Spike,
  ToolHealth,
} from "../../../bindings/github.com/tigawanna/crafted/apps/desktop/internal/telemetry/models";

export const telemetryClient = {
  recent: async () => (await Telemetry.Recent()) ?? [],
  history: async ({ hours }: { hours: number }) => (await Telemetry.History(hours)) ?? [],
  spikes: async ({ limit = 50 }: { limit?: number } = {}) => (await Telemetry.Spikes(limit)) ?? [],
  settings: () => Telemetry.Settings(),
  setSettings: ({ settings }: { settings: Settings }) => Telemetry.SetSettings(settings),
  clearHistory: () => Telemetry.ClearHistory(),
  agentHealth: async ({ days }: { days: number }) => {
    const health = await Telemetry.AgentHealth(days);
    return { ...health, tools: health.tools ?? [] };
  },
  revealAgentRuns: () => Telemetry.RevealAgentRuns(),
  /** Whole-machine CPU, RAM and GPU (cached in Go for a second). */
  machine: () => Telemetry.Machine(),
  beginActivity: ({ name }: { name: string }) => Telemetry.BeginActivity(name),
  endActivity: ({ id }: { id: number }) => Telemetry.EndActivity(id),
  recordAgentRun: ({ run }: { run: AgentRun }) => Telemetry.RecordAgentRun(run),
  onSample({ listener }: { listener: (sample: Sample) => void }) {
    return Events.On(TelemetrySample, (event: { data: Sample }) => listener(event.data));
  },
  onSpike({ listener }: { listener: (spike: Spike) => void }) {
    return Events.On(TelemetrySpike, (event: { data: Spike }) => listener(event.data));
  },
};
