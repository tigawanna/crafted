import {
  queryCollectionToolDefinition as queryTool,
  searchConversationsToolDefinition as listTool,
} from "@repo/isomorphic/agentic/definitions/assistant-data-definitions";
import { DISCOVERY_TOOL_NAME } from "@tanstack/ai";
import { describe, expect, it } from "vitest";
import { createToolStats, toolSchemaBytes } from "./tool-stats.ts";

describe("toolSchemaBytes", () => {
  it("grows with the schemas sent", () => {
    const one = toolSchemaBytes({ tools: [listTool] });
    const two = toolSchemaBytes({ tools: [listTool, queryTool] });
    expect(one).toBeGreaterThan(0);
    expect(two).toBeGreaterThan(one);
  });
});

describe("createToolStats", () => {
  it("counts discovery and calls to tools the model was not sent", () => {
    const stats = createToolStats();
    stats.modelCall({ tools: [listTool] });
    expect(stats.callFields()).toMatchObject({ toolCount: 1 });

    stats.toolCall({ name: queryTool.name });
    stats.toolCall({ name: DISCOVERY_TOOL_NAME });
    stats.modelCall({ tools: [listTool, queryTool] });
    stats.toolCall({ name: queryTool.name });
    stats.toolError();

    expect(stats.runFields()).toMatchObject({
      modelCalls: 2,
      maxToolCount: 2,
      toolCalls: 3,
      discoveryCalls: 1,
      undiscoveredCalls: 1,
      toolErrors: 1,
    });
    expect(stats.runFields().toolSchemaBytesSent).toBe(
      toolSchemaBytes({ tools: [listTool] }) + toolSchemaBytes({ tools: [listTool, queryTool] }),
    );
  });
});
