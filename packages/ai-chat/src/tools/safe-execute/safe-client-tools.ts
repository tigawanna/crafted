/**
 * Makes client tools safe to hand to TanStack's `ChatClient` (1.0.0), which
 * mishandles two things an ordinary tool may do:
 *
 * - Throw before returning a promise. The client then settles the call while
 *   it is still reading the interrupt that asked for it, and the run stops:
 *   no request goes out and no error is reported. A rejected promise is fine.
 * - Return an object with an `undefined` field. Results are sent back as an
 *   interrupt answer, whose serializer rejects `undefined`, so a good result
 *   reaches the model as "Interrupt values must be JSON-compatible".
 *
 * `execute` is wrapped in place, as in inspector/instrument.ts, so `useChat`
 * keeps the tools' own types. Wrapping twice does nothing.
 */
import type { AnyClientTool } from "@tanstack/ai";

const wrapped = new WeakSet<object>();

/** The value as the model would read it: no `undefined`, nothing JSON cannot hold. */
function jsonValue({ value }: { value: unknown }): unknown {
  return value === undefined ? null : JSON.parse(JSON.stringify(value));
}

export function safeClientTools<Tools extends ReadonlyArray<AnyClientTool>>({
  tools,
}: {
  tools: Tools;
}): Tools {
  for (const tool of tools) {
    const execute = tool.execute;
    if (!execute || wrapped.has(tool)) continue;
    wrapped.add(tool);
    // `async` is what turns a synchronous throw into a rejected promise.
    tool.execute = async (args: unknown, context?: unknown) =>
      jsonValue({ value: await execute(args, context) });
  }
  return tools;
}
