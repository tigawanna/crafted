/* Roll rows back to their state at an earlier event. */
import { planRestore } from "@repo/isomorphic/sync/squash-plan";
import type { RestorePlan } from "@repo/isomorphic/sync/squash-plan";
import type { AppDb } from "../../collections/types";
import type { HistoryEvent } from "./history-log";
import { type RowWriter, rowWriters } from "./row-writers";

export type RestoreResult = RestorePlan & { applied: number };

/**
 * Rolls every row touched after `targetId` back to its state at that event.
 * Writes go through the normal collection API, so they become new events and
 * sync like any edit; nothing in the log is rewritten.
 */
export function restoreToEvent(
  db: AppDb,
  events: readonly HistoryEvent[],
  targetId: string,
): RestoreResult {
  const plan = planRestore(events, targetId);
  const writers: Record<string, RowWriter | undefined> = rowWriters(db);
  const now = Date.now();
  let applied = 0;
  for (const step of plan.steps) {
    const writer = writers[step.collectionId];
    if (!writer) continue;
    if (step.kind === "remove") {
      if (!writer.has(step.key)) continue;
      writer.remove(step.key);
    } else {
      // Other devices skip pulled rows older than their copy, so the restore must look new.
      const row =
        typeof step.row.updatedAt === "number" ? { ...step.row, updatedAt: now } : step.row;
      writer.upsert(step.key, row);
    }
    applied += 1;
  }
  return { ...plan, applied };
}
