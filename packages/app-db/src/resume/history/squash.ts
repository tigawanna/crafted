/* Drop superseded synced events from the local log. */
import { planSquash } from "@repo/isomorphic/sync/squash-plan";
import type { AppDb } from "../../collections/types";
import type { HistoryEvent } from "./history-log";

/**
 * Deletes superseded synced events from this device. Pending outbox rows,
 * unresolved inbox rows and the newest inbox row are never touched.
 */
export async function squashLocalEvents(
  db: AppDb,
  events: readonly HistoryEvent[],
  before: number,
) {
  const plan = planSquash(events, { before });
  if (plan.remove.length === 0) return plan;

  // Prunes nothing, but persists the pull cursor first so trimming the inbox can't rewind it.
  await db.pruneSyncedEvents({ olderThanMs: Number.MAX_SAFE_INTEGER });

  const ids = plan.remove.map((event) => event.id);
  const outboxIds = ids.filter((id) => db.collections.outbox.has(id));
  const inboxIds = ids.filter((id) => db.collections.inbox.has(id));
  if (outboxIds.length > 0) await db.collections.outbox.delete(outboxIds).isPersisted.promise;
  if (inboxIds.length > 0) await db.collections.inbox.delete(inboxIds).isPersisted.promise;
  return plan;
}
