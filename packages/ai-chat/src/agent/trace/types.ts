/**
 * The shape of one agent run trace. It mirrors `AgentRun` in the desktop's
 * Go telemetry package (apps/desktop/internal/telemetry/agentruns.go), which
 * stores it; keep the two in step.
 */
export type TraceToolCall = {
  toolCallId: string;
  tool: string;
  /** Unix ms the model asked for the call. */
  at: number;
  durationMs: number;
  ok: boolean;
  /** Asked for by this run, executed by the page; the next run carries its result. */
  pending: boolean;
  args: string;
  result: string;
  error: string;
};

export type TraceMessage = {
  role: string;
  text: string;
  /** Length before trimming. */
  chars: number;
};

export type AgentRunTrace = {
  runId: string;
  threadId: string;
  agent: string;
  model: string;
  startedAt: number;
  durationMs: number;
  outcome: "finished" | "aborted" | "error";
  finishReason: string;
  error: string;
  modelCalls: number;
  toolCalls: TraceToolCall[];
  messages: TraceMessage[];
  droppedMessages: number;
};

/**
 * Where traces go. The desktop registers one that writes them to disk through
 * Go; the web app registers none, so nothing is collected there.
 */
export type AgentTraceSink = {
  /** A run started; returns a function called when it ends (to close an activity mark). */
  start?: (run: { runId: string; agent: string }) => (() => void) | undefined;
  record: (trace: AgentRunTrace) => void;
};
