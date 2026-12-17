// @vitest-environment node
import type { DashboardToolContext } from "../tool-context.ts";
import { beforeEach, describe, expect, it } from "vitest";
import { useLocalToolDb } from "../local-tool-fixtures.ts";
import { pageAssistantClientTools } from "../page-assistant-client-tools.ts";
import { instrumentClientTools } from "./instrument.ts";
import { runToolByHand } from "./run-tool.ts";
import { inspectPageTools } from "./tool-info.ts";
import { clearToolRuns, getToolRuns } from "./trace-store.ts";

const { context, insertJob } = useLocalToolDb();

function dashboardContext(): DashboardToolContext {
  return {
    ...context(),
    handOff() {},
    getGroupTitleIds: () => [],
    getActiveConversationId: () => "inspector",
    getToolPack: () => "library",
  };
}

function semanticSearchTool() {
  const tool = inspectPageTools({ pack: "library", attached: [] }).page.find(
    (candidate) => candidate.name === "semantic_search",
  );
  if (!tool) throw new Error("semantic_search is not in the library pack");
  return tool;
}

beforeEach(() => {
  clearToolRuns();
  insertJob("acme", { company: "Acme", title: "Backend Engineer", description: "Go services." });
});

describe("running a tool by hand", () => {
  it("runs semantic_search and records the result with timing", async () => {
    const run = await runToolByHand({
      tool: semanticSearchTool(),
      inputText: '{ "query": "backend go" }',
      context: dashboardContext(),
    });
    expect(run.ok).toBe(true);
    expect(run.source).toBe("manual");
    expect(run.durationMs).toBeGreaterThanOrEqual(0);
    expect(run.outputChars).toBeGreaterThan(0);
    expect(JSON.stringify(run.result)).toContain("acme");
    expect(getToolRuns()[0]?.id).toBe(run.id);
  });

  it("reports input that fails the schema without running", async () => {
    const run = await runToolByHand({
      tool: semanticSearchTool(),
      inputText: '{ "query": "x" }',
      context: dashboardContext(),
    });
    expect(run.ok).toBe(false);
    expect(run.error).toMatch(/^Input failed the schema: query:/);
  });

  it("reports invalid JSON", async () => {
    const run = await runToolByHand({
      tool: semanticSearchTool(),
      inputText: "{ query",
      context: dashboardContext(),
    });
    expect(run.error).toMatch(/^Invalid JSON/);
  });
});

describe("instrumented model calls", () => {
  it("records a model call once and skips manual runs", async () => {
    instrumentClientTools({ tools: pageAssistantClientTools });
    instrumentClientTools({ tools: pageAssistantClientTools });
    const tool = semanticSearchTool();
    await tool.executor?.execute?.(
      { query: "backend go" },
      { toolCallId: "call-1", context: dashboardContext() },
    );
    await runToolByHand({ tool, inputText: '{ "query": "backend" }', context: dashboardContext() });
    const runs = getToolRuns();
    expect(runs.map((run) => run.source)).toEqual(["manual", "model"]);
    expect(runs[1]?.id).toBe("call-1");
    expect(runs[1]?.ok).toBe(true);
  });
});
