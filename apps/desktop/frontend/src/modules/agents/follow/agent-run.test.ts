import { describe, expect, it } from "vite-plus/test";
import type { AgentCall } from "../agents-client";
import { afterCall, afterNavigation, afterQuiet, noAgentRun, QUIET_MS } from "./agent-run";

function call(change: Partial<AgentCall> = {}): AgentCall {
  return {
    client: "claude-code",
    tool: "write_rows",
    outcome: "done",
    message: "",
    writes: [{ type: "update", collection: "resumeSummary", key: "s1" }],
    texts: [],
    at: 1000,
    ...change,
  };
}

describe("agent run", () => {
  it("says who is working and on what", () => {
    const run = afterCall({ run: noAgentRun, call: call() });
    expect(run).toMatchObject({ phase: "working", name: "Claude Code", label: "Edited summary" });
  });

  it("holds following once the user leaves the page, until the next run", () => {
    const followed = { ...afterCall({ run: noAgentRun, call: call() }), followed: "/resumes/a" };
    expect(afterNavigation({ run: followed, path: "/resumes/a" }).held).toBe(false);
    const held = afterNavigation({ run: followed, path: "/jobs" });
    expect(held.held).toBe(true);
    expect(afterCall({ run: held, call: call() }).held).toBe(true);
    const finished = afterCall({
      run: held,
      call: call({ outcome: "finished", message: "Done." }),
    });
    expect(finished).toMatchObject({ phase: "finished", label: "Finished: Done." });
    expect(afterCall({ run: finished, call: call() }).held).toBe(false);
  });

  it("goes quiet only after a real pause", () => {
    const run = afterCall({ run: noAgentRun, call: call() });
    expect(afterQuiet({ run, now: 1000 + QUIET_MS - 1 }).phase).toBe("working");
    expect(afterQuiet({ run, now: 1000 + QUIET_MS }).phase).toBe("quiet");
  });
});
