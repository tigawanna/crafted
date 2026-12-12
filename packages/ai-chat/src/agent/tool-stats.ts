/**
 * Tool numbers for the usage log (plan 04-02 §1): how much tool schema each
 * model call carries, and how many calls were spent on discovery or errors.
 */
import { convertSchemaToJsonSchema, DISCOVERY_TOOL_NAME, type Tool } from "@tanstack/ai";

const encoder = new TextEncoder();

/** Bytes of the tool list as JSON: name, description and JSON Schema, roughly what the provider gets. */
export function toolSchemaBytes({ tools }: { tools: ReadonlyArray<Tool> }) {
  const sent = tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    parameters: convertSchemaToJsonSchema(tool.inputSchema),
  }));
  return encoder.encode(JSON.stringify(sent)).length;
}

/** Counts across one `chat()` run. Each model call replaces `advertised`. */
export function createToolStats() {
  let advertised = new Set<string>();
  const call = { toolCount: 0, toolSchemaBytes: 0 };
  const run = {
    modelCalls: 0,
    maxToolCount: 0,
    toolSchemaBytesSent: 0,
    toolCalls: 0,
    discoveryCalls: 0,
    /** Calls to a tool the model was not sent yet: the lazy-discovery round trip. */
    undiscoveredCalls: 0,
    toolErrors: 0,
  };

  return {
    /** A model call is about to go out with these tools. */
    modelCall({ tools }: { tools: ReadonlyArray<Tool> }) {
      advertised = new Set(tools.map((tool) => tool.name));
      call.toolCount = tools.length;
      call.toolSchemaBytes = toolSchemaBytes({ tools });
      run.modelCalls += 1;
      run.maxToolCount = Math.max(run.maxToolCount, call.toolCount);
      run.toolSchemaBytesSent += call.toolSchemaBytes;
    },
    /** The model asked for a tool. */
    toolCall({ name }: { name: string }) {
      run.toolCalls += 1;
      if (name === DISCOVERY_TOOL_NAME) run.discoveryCalls += 1;
      else if (!advertised.has(name)) run.undiscoveredCalls += 1;
    },
    toolError() {
      run.toolErrors += 1;
    },
    callFields: () => ({ ...call }),
    runFields: () => ({ ...run }),
  };
}
