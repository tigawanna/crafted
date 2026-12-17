/**
 * Records one agent run for the desktop's telemetry: every tool call with its
 * arguments, result, error and duration, how the run ended, and a trimmed
 * copy of the chat it started from.
 *
 * Tool calls are read from the stream, not from `onAfterToolCall`, because
 * the assistants' tools are client tools: `chat()` asks the page to run them
 * and the result arrives at the start of the *next* run, as a
 * TOOL_CALL_RESULT chunk (TanStack emits that chunk for server tools too).
 * A call still waiting at the end of a run is kept in `waiting` below, so the
 * run that receives its result can report the full duration.
 */
import type { ChatMiddleware, ModelMessage, StreamChunk } from "@tanstack/ai";
import { clipText, trimMessages } from "./trim.ts";
import { errorMessage, toolOutcome } from "./tool-results.ts";
import type { AgentRunTrace, AgentTraceSink, TraceToolCall } from "./types.ts";

/** Calls asked for by an earlier run whose result has not come back yet. */
const waiting = new Map<string, TraceToolCall & { argsDone: boolean }>();
const MAX_WAITING = 200;

type OpenCall = TraceToolCall & { argsDone: boolean };

function remember({ call }: { call: OpenCall }) {
  waiting.set(call.toolCallId, call);
  // Maps iterate in insertion order, so the first key is the oldest.
  while (waiting.size > MAX_WAITING) {
    const oldest = waiting.keys().next().value;
    if (oldest === undefined) break;
    waiting.delete(oldest);
  }
}

function newCall({ id, tool }: { id: string; tool: string }): OpenCall {
  return {
    toolCallId: id,
    tool,
    at: Date.now(),
    durationMs: 0,
    ok: false,
    pending: true,
    args: "",
    result: "",
    error: "",
    argsDone: false,
  };
}

/** A result is usually a JSON string; multimodal results are AG-UI content parts. */
function resultText({ content }: { content: string | ReadonlyArray<{ type: string }> }): string {
  if (typeof content === "string") return content;
  return content
    .map((part) => ("text" in part && typeof part.text === "string" ? part.text : `[${part.type}]`))
    .join("\n");
}

type RecorderOptions = { agent: string; model: string; sink: AgentTraceSink };

/** The run's bookkeeping, apart from the middleware so tests can drive it. */
export function createRunRecorder({ agent, model, sink }: RecorderOptions) {
  const startedAt = Date.now();
  const calls = new Map<string, OpenCall>();
  let modelCalls = 0;
  let conversation = trimMessages({ messages: [] });
  let runId = "";
  let threadId = "";
  let end: (() => void) | undefined;

  function track({ chunk }: { chunk: StreamChunk }) {
    if (chunk.type === "TOOL_CALL_START") {
      if (calls.has(chunk.toolCallId)) return;
      const earlier = waiting.get(chunk.toolCallId);
      calls.set(
        chunk.toolCallId,
        earlier ?? newCall({ id: chunk.toolCallId, tool: chunk.toolCallName }),
      );
      return;
    }
    if (chunk.type === "TOOL_CALL_ARGS") {
      const call = calls.get(chunk.toolCallId);
      if (call && !call.argsDone) call.args = clipText({ text: call.args + chunk.delta });
      return;
    }
    if (chunk.type === "TOOL_CALL_END") {
      const call = calls.get(chunk.toolCallId);
      if (call) call.argsDone = true;
      return;
    }
    if (chunk.type === "TOOL_CALL_RESULT") {
      const call =
        calls.get(chunk.toolCallId) ??
        waiting.get(chunk.toolCallId) ??
        newCall({ id: chunk.toolCallId, tool: "unknown" });
      const content = resultText({ content: chunk.content });
      const outcome = toolOutcome({ chunk, content });
      call.pending = false;
      call.ok = outcome.ok;
      call.error = clipText({ text: outcome.error });
      call.result = clipText({ text: content });
      call.durationMs = Date.now() - call.at;
      calls.set(chunk.toolCallId, call);
      waiting.delete(chunk.toolCallId);
    }
  }

  function finish({
    outcome,
    finishReason = "",
    error = "",
  }: {
    outcome: AgentRunTrace["outcome"];
    finishReason?: string;
    error?: string;
  }) {
    end?.();
    const toolCalls = [...calls.values()].map(({ argsDone: _argsDone, ...call }) => call);
    for (const call of calls.values()) if (call.pending) remember({ call });
    sink.record({
      runId,
      threadId,
      agent,
      model,
      startedAt,
      durationMs: Date.now() - startedAt,
      outcome,
      finishReason,
      error,
      modelCalls,
      toolCalls,
      messages: conversation.messages,
      droppedMessages: conversation.dropped,
    });
  }

  return {
    start(run: { runId: string; threadId: string; messages: ReadonlyArray<ModelMessage> }) {
      runId = run.runId;
      threadId = run.threadId;
      conversation = trimMessages({ messages: run.messages });
      end = sink.start?.({ runId, agent });
    },
    modelCall() {
      modelCalls += 1;
    },
    track,
    finish,
  };
}

export function agentTraceMiddleware(options: RecorderOptions): ChatMiddleware {
  const recorder = createRunRecorder(options);
  return {
    name: "agent-trace",
    onStart(ctx) {
      recorder.start({ runId: ctx.runId, threadId: ctx.threadId, messages: ctx.messages });
    },
    onConfig(ctx) {
      if (ctx.phase === "beforeModel") recorder.modelCall();
    },
    onChunk(_ctx, chunk) {
      recorder.track({ chunk });
    },
    onFinish(_ctx, info) {
      recorder.finish({ outcome: "finished", finishReason: info.finishReason ?? "" });
    },
    onAbort(_ctx, info) {
      recorder.finish({ outcome: "aborted", error: info.reason ?? "" });
    },
    onError(_ctx, info) {
      recorder.finish({ outcome: "error", error: errorMessage({ error: info.error }) });
    },
  };
}
