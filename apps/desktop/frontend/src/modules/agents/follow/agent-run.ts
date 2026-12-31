/* What an agent is doing right now, as pure state changes: the status bar and
   Follow agent both read it. */
import type { AgentCall } from "../agents-client";
import { agentName, describeCall } from "./describe";

/** This long without a call and the agent counts as done, if it never said so. */
export const QUIET_MS = 60_000;

export type AgentRun = {
  phase: "none" | "working" | "quiet" | "finished";
  name: string;
  /** The last call, in words. */
  label: string;
  at: number;
  /** The page that shows the last change. */
  target: string | null;
  /** The page Follow agent opened last; leaving it holds following. */
  followed: string | null;
  /** The user went elsewhere during this run, so it no longer moves them. */
  held: boolean;
};

export const noAgentRun: AgentRun = {
  phase: "none",
  name: "",
  label: "",
  at: 0,
  target: null,
  followed: null,
  held: false,
};

export function afterCall({ run, call }: { run: AgentRun; call: AgentCall }): AgentRun {
  // Reading or closing without ever having changed anything is not worth a page.
  const fresh = run.phase !== "working";
  return {
    phase: call.outcome === "finished" ? "finished" : "working",
    name: agentName({ client: call.client }),
    label: describeCall({ call }),
    at: call.at,
    target: fresh && call.outcome !== "finished" ? null : run.target,
    followed: fresh ? null : run.followed,
    held: fresh ? false : run.held,
  };
}

export function afterQuiet({ run, now }: { run: AgentRun; now: number }): AgentRun {
  if (run.phase !== "working" || now - run.at < QUIET_MS) return run;
  return { ...run, phase: "quiet" };
}

/** The page changed. Going somewhere Follow agent didn't send them holds following. */
export function afterNavigation({ run, path }: { run: AgentRun; path: string }): AgentRun {
  if (run.phase !== "working" || !run.followed || run.held || path === run.followed) return run;
  return { ...run, held: true };
}
