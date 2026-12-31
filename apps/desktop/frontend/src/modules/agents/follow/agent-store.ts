/* Holds the current agent run for the session, and the Follow agent choice in
   localStorage. Components read them with useAgentRun() and useFollowAgent(). */
import { useSyncExternalStore } from "react";
import { noAgentRun, type AgentRun } from "./agent-run";

const FOLLOW_STORAGE_KEY = "cravfted-follow-agent";

function readFollow(): boolean {
  try {
    return localStorage.getItem(FOLLOW_STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

let run = noAgentRun;
let follow = readFollow();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify() {
  for (const listener of listeners) listener();
}

export function getAgentRun(): AgentRun {
  return run;
}

export function updateAgentRun({ change }: { change: (current: AgentRun) => AgentRun }) {
  const next = change(run);
  if (next === run) return;
  run = next;
  notify();
}

export function getFollowAgent(): boolean {
  return follow;
}

export function setFollowAgent({ on }: { on: boolean }) {
  follow = on;
  // Switching it on is also how to pick following up again after leaving the page.
  if (on) run = { ...run, held: false, followed: null };
  try {
    localStorage.setItem(FOLLOW_STORAGE_KEY, on ? "on" : "off");
  } catch {
    // The choice still holds for this session when storage is unavailable.
  }
  notify();
}

export function useAgentRun(): AgentRun {
  return useSyncExternalStore(subscribe, getAgentRun);
}

export function useFollowAgent(): boolean {
  return useSyncExternalStore(subscribe, getFollowAgent);
}
