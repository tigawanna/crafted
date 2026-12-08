/* This device's outbox and inbox as one event log, and the slice that touches a résumé. */
import { layoutReferencedIds, resumeLayoutSchema } from "@repo/isomorphic/resume/layout";
import type { RestorableEvent } from "@repo/isomorphic/sync/squash-plan";
import type { InboxEntry, OutboxEntry } from "event-sourced-collection";
import type { AppDb } from "../../collections/types";
import { linkedEntityIds } from "../../rows/library-resolve";

/** Unpushed outbox events have no server seq yet; they sort after everything pulled. */
export const PENDING_ORDER_BASE = 2 ** 50;

export type HistoryEvent = RestorableEvent & {
  origin: "local" | "remote";
  synced: boolean;
  timestamp: number;
};

export const rowOf = (event: { collectionId: string; key: string }) =>
  `${event.collectionId}\u0000${event.key}`;

export function fromOutbox(entry: OutboxEntry): HistoryEvent {
  const seq = entry.globalSeq ?? 0;
  return {
    id: entry.eventId,
    collectionId: entry.collectionId,
    key: String(entry.key),
    type: entry.type,
    payload: entry.payload,
    previous: entry.previous,
    order: seq > 0 ? seq : PENDING_ORDER_BASE + entry.localSeq,
    at: entry.timestamp,
    timestamp: entry.timestamp,
    pinned: !entry.sync,
    origin: "local",
    synced: entry.sync,
  };
}

export function fromInbox(entry: InboxEntry, newestSeq: number): HistoryEvent {
  return {
    id: entry.eventId,
    collectionId: entry.collectionId,
    key: String(entry.key),
    type: entry.type,
    payload: entry.payload,
    previous: entry.previous,
    order: entry.globalSeq,
    at: entry.timestamp,
    timestamp: entry.timestamp,
    // The pull cursor falls back to the newest inbox seq, so that row must stay.
    pinned: !entry.sync || entry.skipped || entry.globalSeq === newestSeq,
    origin: "remote",
    synced: entry.sync,
  };
}

/** This device's outbox and inbox as one log, newest first. */
export function mergeEventHistory(
  outbox: readonly OutboxEntry[],
  inbox: readonly InboxEntry[],
): HistoryEvent[] {
  const newestSeq = inbox.reduce((max, entry) => Math.max(max, entry.globalSeq), 0);
  const byId = new Map<string, HistoryEvent>();
  for (const entry of outbox) byId.set(entry.eventId, fromOutbox(entry));
  for (const entry of inbox) {
    const remote = fromInbox(entry, newestSeq);
    const local = byId.get(entry.eventId);
    if (!local) byId.set(entry.eventId, remote);
    else if (remote.pinned) local.pinned = true;
  }
  return [...byId.values()].sort((a, b) => b.order - a.order);
}

/**
 * Every event for a row that belongs to the résumé: the résumé itself, rows
 * scoped to it, and library rows it links to now or linked to in its history.
 * All of a row's events are kept together so squash and restore see the full chain.
 */
export function resumeEventHistory(
  db: AppDb,
  events: readonly HistoryEvent[],
  resumeId: string,
): HistoryEvent[] {
  const linked = linkedEntityIds(db, resumeId);
  for (const event of events) {
    if (event.collectionId === "resume" && event.key === resumeId) {
      const past = resumeLayoutSchema.safeParse(event.payload.layout);
      if (past.success) for (const id of layoutReferencedIds(past.data)) linked.add(id);
      continue;
    }
    if (event.payload.resumeId !== resumeId) continue;
    for (const [field, value] of Object.entries(event.payload)) {
      if (field !== "id" && field !== "resumeId" && field.endsWith("Id")) {
        if (typeof value === "string") linked.add(value);
      }
    }
  }

  const rows = new Set<string>();
  for (const event of events) {
    if (
      (event.collectionId === "resume" && event.key === resumeId) ||
      event.payload.resumeId === resumeId ||
      linked.has(event.key)
    ) {
      rows.add(rowOf(event));
    }
  }
  return events.filter((event) => rows.has(rowOf(event)));
}
