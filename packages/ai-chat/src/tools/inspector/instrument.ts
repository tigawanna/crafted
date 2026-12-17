/**
 * Wraps each client tool's `execute` so every call the model makes is timed
 * and recorded in the trace store. The chat client looks tools up by name and
 * calls `execute` itself, so wrapping in place is the one seam that sees the
 * real arguments, result and duration without changing `useChat`'s types.
 * Call it only in dev builds; it is idempotent.
 */
import type { AnyClientTool } from "@tanstack/ai";
import { errorText, startToolRun } from "./trace-store.ts";

const instrumented = new WeakSet<object>();

function callId({ context }: { context: unknown }) {
  if (typeof context === "object" && context !== null && "toolCallId" in context) {
    const id = context.toolCallId;
    if (typeof id === "string") return id;
  }
  return `call-${Date.now()}`;
}

/** Manual runs from the inspector record themselves; skip them here. */
export const INSPECTOR_RUN_FLAG = "inspectorRun";

function isInspectorRun({ context }: { context: unknown }) {
  return typeof context === "object" && context !== null && INSPECTOR_RUN_FLAG in context;
}

export function instrumentClientTools({ tools }: { tools: ReadonlyArray<AnyClientTool> }) {
  for (const tool of tools) {
    const execute = tool.execute;
    if (!execute || instrumented.has(tool)) continue;
    instrumented.add(tool);
    tool.execute = async (args: unknown, context?: unknown) => {
      if (isInspectorRun({ context })) return execute(args, context);
      const finish = startToolRun({
        id: callId({ context }),
        tool: tool.name,
        source: "model",
        args,
      });
      try {
        const result: unknown = await execute(args, context);
        finish({ result });
        return result;
      } catch (error: unknown) {
        finish({ error: errorText({ error }) });
        throw error;
      }
    };
  }
}
