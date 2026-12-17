/**
 * Which chat the tool inspector looks at. Each chat on screen registers a
 * source; the most recent one wins (the résumé chat over the dashboard
 * bubble), and unregistering hands back to the one below. Sources are read
 * through a getter so they always carry the chat's latest context.
 */
import type { AnyClientTool, Tool } from "@tanstack/ai";

export type InspectorSource = {
  id: string;
  /** Shown in the inspector's title, e.g. the page or "Résumé chat". */
  label: string;
  /** What the model gets on this request. */
  sent: ReadonlyArray<Tool>;
  /** What it could be given by attaching (dashboard only). */
  others: ReadonlyArray<Tool>;
  executors: ReadonlyArray<AnyClientTool>;
  /** Passed to `execute` for hand runs, as the chat passes it. */
  context: unknown;
  /** True when attaching changes what the model is sent. */
  attachable: boolean;
  /** Puts "Call the `name` tool to …" in the chat's composer. */
  onAsk: (input: { name: string }) => void;
};

type Entry = { id: string; get: () => InspectorSource };

let stack: ReadonlyArray<Entry> = [];
let version = 0;
const listeners = new Set<() => void>();

function emit() {
  version += 1;
  for (const listener of listeners) listener();
}

export function subscribeInspectorSource({ listener }: { listener: () => void }) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Changes whenever the current source does; a stable snapshot for React. */
export function getInspectorSourceVersion() {
  return version;
}

export function getInspectorSource(): InspectorSource | null {
  return stack.at(-1)?.get() ?? null;
}

export function registerInspectorSource({ id, get }: { id: string; get: () => InspectorSource }) {
  stack = [...stack.filter((entry) => entry.id !== id), { id, get }];
  emit();
  return () => {
    stack = stack.filter((entry) => entry.id !== id);
    emit();
  };
}

/** Call when a registered source's tools change (navigation, attaching). */
export function notifyInspectorSource() {
  emit();
}
