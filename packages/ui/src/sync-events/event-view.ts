/* One row shape for outbox and inbox tables, shared by the web and desktop events pages. */
import type { InboxEntry, MutationType, OutboxEntry } from "event-sourced-collection";

export { formatLocaleDateTime as formatEventDate } from "@repo/utils/date-helpers";

export type SyncEventView = {
  id: string;
  eventId: string;
  collectionId: string;
  type: MutationType;
  key: string;
  payload: Record<string, unknown>;
  timestamp: number;
  sync: boolean;
  globalSeq: number | null;
  /** How many times sync tried this event; 0 until it fails once. */
  attemptCount: number;
  /** The last error sync hit for this event, kept while it waits to retry. */
  lastError: string | null;
};

export function toEventView(entry: OutboxEntry | InboxEntry): SyncEventView {
  return {
    id: entry.eventId,
    eventId: entry.eventId,
    collectionId: entry.collectionId,
    type: entry.type,
    key: String(entry.key),
    payload: entry.payload,
    timestamp: entry.timestamp,
    sync: entry.sync,
    globalSeq: entry.globalSeq ?? null,
    attemptCount: entry.attemptCount ?? 0,
    lastError: entry.lastError ?? null,
  };
}
