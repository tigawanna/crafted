// @vitest-environment node
import { toggleAttachedTool } from "@repo/ai-chat/tools/inspector/attached-tools";
import { registerInspectorSource } from "@repo/ai-chat/tools/inspector/source-store";
import {
  dashboardInspectorSource,
  resumeInspectorSource,
} from "@repo/ai-chat/tools/inspector/sources";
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
  it("says so when no chat is open", () => {
    expect(renderToString(<ToolInspector onAsk={() => {}} />)).toContain(
      "No assistant chat is open",
    );
  });

  it("lists the page's tools and the attachable rest", () => {
    toggleAttachedTool({ name: "save_job" });
    const unregister = registerInspectorSource({
      id: "dashboard",
      get: () =>
        dashboardInspectorSource({
          label: "Library",
          pack: "library",
          context: dashboardContext(),
          onAsk: () => {},
        }),
    });
    const html = renderToString(<ToolInspector onAsk={() => {}} />);
    expect(html).toContain("semantic_search");
    expect(html).toContain("query_collection");
    expect(html).toContain("Tools (5)");
    expect(html).toContain("save_job");
    expect(html).toContain("attached");
    unregister();
    toggleAttachedTool({ name: "save_job" });
  });

  it("shows the résumé chat's tools while it is open, over the dashboard's", () => {
    const offDashboard = registerInspectorSource({
      id: "dashboard",
      get: () =>
        dashboardInspectorSource({
          label: "Library",
          pack: "library",
          context: dashboardContext(),
          onAsk: () => {},
        }),
    });
    const offResume = registerInspectorSource({
      id: "resume",
      get: () => resumeInspectorSource({ context: context(), onAsk: () => {} }),
    });
    const html = renderToString(<ToolInspector onAsk={() => {}} />);
    expect(html).toContain("get_resume");
    expect(html).not.toContain("Other pages");
    offResume();
    expect(renderToString(<ToolInspector onAsk={() => {}} />)).not.toContain("get_resume");
    offDashboard();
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
