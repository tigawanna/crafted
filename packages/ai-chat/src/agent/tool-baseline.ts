/**
 * The static half of the tool baseline (plan 04-02 §1): what the first model
 * call of a run carries before any discovery. Live runs add the dynamic half
 * (discovery and error calls) through the usage log.
 */
import { DISCOVERY_TOOL_NAME, renderLazyCatalogEntry, type Tool } from "@tanstack/ai";
import { toolSchemaBytes } from "./tool-stats.ts";

/**
 * The discovery tool the agent loop adds when any tool is lazy. Mirrors
 * TanStack's `LazyToolManager` with `includeDescription: "first-sentence"`,
 * which `runAgentChat` uses.
 */
function discoveryTool({ lazy }: { lazy: ReadonlyArray<Tool> }): Tool {
  const catalog = lazy
    .map((tool) => renderLazyCatalogEntry(tool.name, tool.description, "first-sentence"))
    .join(", ");
  return {
    name: DISCOVERY_TOOL_NAME,
    description: `You have access to additional tools that can be discovered. Available tools: [${catalog}]. Call this tool with a list of tool names to discover their full descriptions and argument schemas before using them.`,
    inputSchema: {
      type: "object",
      properties: {
        toolNames: {
          type: "array",
          items: { type: "string" },
          description:
            "List of tool names to discover. Each name must match one of the available tools.",
        },
      },
      required: ["toolNames"],
    },
  };
}

export function toolBaseline({ tools }: { tools: ReadonlyArray<Tool> }) {
  const eager = tools.filter((tool) => !tool.lazy);
  const lazy = tools.filter((tool) => tool.lazy);
  const firstCall = lazy.length > 0 ? [...eager, discoveryTool({ lazy })] : eager;
  return {
    tools: tools.length,
    eager: eager.length,
    lazy: lazy.length,
    firstCallTools: firstCall.length,
    firstCallBytes: toolSchemaBytes({ tools: firstCall }),
    allSchemaBytes: toolSchemaBytes({ tools }),
    eagerNames: eager.map((tool) => tool.name),
  };
}
