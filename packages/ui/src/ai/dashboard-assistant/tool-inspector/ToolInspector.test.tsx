// @vitest-environment node
import { toggleAttachedTool } from "@repo/ai-chat/tools/inspector/attached-tools";
import { startToolRun } from "@repo/ai-chat/tools/inspector/trace-store";
import { useLocalToolDb } from "@repo/ai-chat/tools/local-tool-fixtures";
import { renderToString } from "react-dom/server";
import type { DashboardToolContext } from "@repo/ai-chat/tools/tool-context";
import { describe, expect, it } from "vitest";
import { ToolCallTiming } from "./ToolCallTiming";
import { ToolInspector } from "./ToolInspector";

const { context } = useLocalToolDb();

function dashboardContext(): DashboardToolContext {
  return {
    ...context(),
    handOff() {},
    getGroupTitleIds: () => [],
    getActiveConversationId: () => "inspector",
    getToolPack: () => "library",
  };
}

describe("ToolInspector", () => {
  it("lists the page's tools and the attachable rest", () => {
    toggleAttachedTool({ name: "save_job" });
    const html = renderToString(
      <ToolInspector pack="library" context={dashboardContext()} onAttach={() => {}} />,
    );
    expect(html).toContain("semantic_search");
    expect(html).toContain("query_collection");
    expect(html).toContain("Tools (4)");
    expect(html).toContain("save_job");
    expect(html).toContain("attached");
    toggleAttachedTool({ name: "save_job" });
  });

  it("shows a recorded tool call's timing inline", () => {
    const finish = startToolRun({
      id: "call-9",
      tool: "semantic_search",
      source: "model",
      args: {},
    });
    finish({ result: { hits: [] } });
    const html = renderToString(<ToolCallTiming toolCallId="call-9" />);
    expect(html).toMatch(/\d+ ms.* · 11 chars/);
  });
});
