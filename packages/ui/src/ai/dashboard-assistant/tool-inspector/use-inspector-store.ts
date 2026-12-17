/**
 * React views of the inspector's module-level stores (tool runs and attached
 * tools in `@repo/ai-chat/tools/inspector`).
 */
import {
  getAttachedTools,
  subscribeAttachedTools,
} from "@repo/ai-chat/tools/inspector/attached-tools";
import {
  getInspectorSource,
  getInspectorSourceVersion,
  subscribeInspectorSource,
} from "@repo/ai-chat/tools/inspector/source-store";
import { getToolRuns, subscribeToolRuns } from "@repo/ai-chat/tools/inspector/trace-store";
import { useSyncExternalStore } from "react";

function subscribeRuns(listener: () => void) {
  return subscribeToolRuns({ listener });
}

function subscribeAttached(listener: () => void) {
  return subscribeAttachedTools({ listener });
}

function subscribeSource(listener: () => void) {
  return subscribeInspectorSource({ listener });
}

/** The chat the inspector looks at; re-reads it whenever a source registers or changes. */
export function useInspectorSource() {
  useSyncExternalStore(subscribeSource, getInspectorSourceVersion, getInspectorSourceVersion);
  return getInspectorSource();
}

export function useToolRuns() {
  return useSyncExternalStore(subscribeRuns, getToolRuns, getToolRuns);
}

export function useAttachedTools() {
  return useSyncExternalStore(subscribeAttached, getAttachedTools, getAttachedTools);
}

/** The latest run recorded for one chat tool call, for the inline timing badge. */
export function useToolRun({ toolCallId }: { toolCallId: string }) {
  const runs = useToolRuns();
  return runs.find((run) => run.id === toolCallId);
}
