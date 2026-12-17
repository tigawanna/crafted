/* Sends each assistant run's trace to Go (Settings → Performance → Assistant
   tools; full traces in agent-runs/*.jsonl), and marks the run as an activity
   so a CPU spike during it names it. Failures here never reach the chat. */
import { setAgentTraceSink, type AgentTraceSink } from "@/components/ai/telemetry/agent-trace-sink";
import { telemetryClient } from "./telemetry-client";

const sink: AgentTraceSink = {
  start({ agent }) {
    const id = telemetryClient.beginActivity({ name: `agent ${agent}` });
    return () => {
      void id.then((value) => telemetryClient.endActivity({ id: value })).catch(() => undefined);
    };
  },
  record(trace) {
    void telemetryClient.recordAgentRun({ run: trace }).catch((error: unknown) => {
      console.warn("Could not save the assistant run trace", error);
    });
  },
};

/** Installs the sink; returns the function that removes it. */
export function installAgentTraceSink() {
  setAgentTraceSink({ sink });
  return () => setAgentTraceSink({ sink: undefined });
}
