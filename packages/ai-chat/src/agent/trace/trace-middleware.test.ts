import { EventType, type ModelMessage, type StreamChunk } from "@tanstack/ai";
import { describe, expect, it, vi } from "vitest";
import { createRunRecorder } from "./trace-middleware.ts";
import { trimMessages } from "./trim.ts";
import type { AgentRunTrace } from "./types.ts";

function chunks({ id, tool, args }: { id: string; tool: string; args: string }): StreamChunk[] {
  return [
    { type: "TOOL_CALL_START", timestamp: 1, toolCallId: id, toolCallName: tool },
    { type: EventType.TOOL_CALL_ARGS, timestamp: 1, toolCallId: id, delta: args },
    { type: "TOOL_CALL_END", timestamp: 1, toolCallId: id },
  ];
}

function result({
  id,
  content,
  failed,
}: {
  id: string;
  content: string;
  failed?: boolean;
}): StreamChunk {
  return {
    type: EventType.TOOL_CALL_RESULT,
    timestamp: 2,
    messageId: "m",
    toolCallId: id,
    content,
    ...(failed ? { metadata: { tanstack: { state: "output-error" } } } : {}),
  };
}

function recorder() {
  const traces: AgentRunTrace[] = [];
  const end = vi.fn();
  const sink = { start: vi.fn(() => end), record: (trace: AgentRunTrace) => traces.push(trace) };
  return {
    traces,
    end,
    sink,
    make: () => createRunRecorder({ agent: "dashboard", model: "m", sink }),
  };
}

describe("agent trace recorder", () => {
  it("carries a client tool call from the run that asked to the run that got the result", () => {
    const { traces, end, make } = recorder();
    const first = make();
    first.start({ runId: "r1", threadId: "t", messages: [] });
    first.modelCall();
    for (const chunk of chunks({
      id: "c1",
      tool: "query_collection",
      args: '{"collection":"jobs"}',
    })) {
      first.track({ chunk });
    }
    first.finish({ outcome: "finished", finishReason: "tool_calls" });
    expect(end).toHaveBeenCalledOnce();
    expect(traces[0]?.toolCalls[0]).toMatchObject({ tool: "query_collection", pending: true });

    const second = make();
    second.start({ runId: "r2", threadId: "t", messages: [] });
    // TanStack replays START/ARGS/END before the result; args must not double.
    for (const chunk of chunks({
      id: "c1",
      tool: "query_collection",
      args: '{"collection":"jobs"}',
    })) {
      second.track({ chunk });
    }
    second.track({
      chunk: result({ id: "c1", content: '{"error":"Unknown collection"}', failed: true }),
    });
    second.finish({ outcome: "finished", finishReason: "stop" });
    const call = traces[1]?.toolCalls[0];
    expect(call).toMatchObject({
      tool: "query_collection",
      pending: false,
      ok: false,
      error: "Unknown collection",
      args: '{"collection":"jobs"}',
    });
  });

  it("counts a returned { error } as a failure and a normal result as success", () => {
    const { traces, make } = recorder();
    const run = make();
    run.start({ runId: "r", threadId: "t", messages: [] });
    for (const chunk of chunks({ id: "a", tool: "get_job", args: "{}" })) run.track({ chunk });
    for (const chunk of chunks({ id: "b", tool: "get_job", args: "{}" })) run.track({ chunk });
    run.track({ chunk: result({ id: "a", content: '{"error":"Not found"}' }) });
    run.track({ chunk: result({ id: "b", content: '{"id":"j1"}' }) });
    run.finish({ outcome: "error", error: "boom" });
    expect(traces[0]?.toolCalls.map((c) => [c.ok, c.error])).toEqual([
      [false, "Not found"],
      [true, ""],
    ]);
    expect(traces[0]).toMatchObject({ outcome: "error", error: "boom", agent: "dashboard" });
  });
});

describe("trimMessages", () => {
  it("keeps the first and last tenth and counts the rest", () => {
    const messages: ModelMessage[] = Array.from({ length: 50 }, (_, i) => ({
      role: i % 2 === 0 ? "user" : "assistant",
      content: `message ${i}`,
    }));
    const trimmed = trimMessages({ messages });
    expect(trimmed.messages).toHaveLength(10);
    expect(trimmed.dropped).toBe(40);
    expect(trimmed.messages[0]?.text).toBe("message 0");
    expect(trimmed.messages.at(-1)?.text).toBe("message 49");
  });

  it("keeps short chats whole and clips long messages", () => {
    const trimmed = trimMessages({ messages: [{ role: "user", content: "x".repeat(5_000) }] });
    expect(trimmed.dropped).toBe(0);
    expect(trimmed.messages[0]?.chars).toBe(5_000);
    expect(trimmed.messages[0]?.text.length).toBeLessThan(700);
  });
});
