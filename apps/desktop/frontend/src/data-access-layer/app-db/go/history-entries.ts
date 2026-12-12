/* Maps Go history entries (bindings) onto the TypeScript engine's OutboxEntry /
   InboxEntry / DeadLetterEntry, so shared history code reads desktop events unchanged. */
import type {
  DeadLetterDirection,
  DeadLetterEntry,
  DeadLetterReason,
  InboxEntry,
  MutationType,
  OutboxEntry,
  OutboxSyncStatus,
} from "event-sourced-collection";
import type {
  DeadLetterEntry as GoDeadLetterEntry,
  InboxEntry as GoInboxEntry,
  OutboxEntry as GoOutboxEntry,
  Payload,
} from "../../../../bindings/github.com/tigawanna/locally-first/packages/event-sourced-go/models";

function mutationType(value: string): MutationType {
  if (value === "insert" || value === "update" || value === "delete") return value;
  throw new Error(`store: unknown mutation type ${value}`);
}

function syncStatus(value: string): OutboxSyncStatus {
  if (value === "pending" || value === "synced" || value === "failed") return value;
  return "pending";
}

function deadLetterReason(value: string): DeadLetterReason {
  switch (value) {
    case "rejected":
    case "maxAttemptsExceeded":
    case "conflict":
    case "manual":
    case "replayFailed":
      return value;
    default:
      return "rejected";
  }
}

function direction(value: string): DeadLetterDirection {
  return value === "inbound" ? "inbound" : "outbound";
}

function eventKey(value: unknown): string | number {
  return typeof value === "number" ? value : String(value);
}

function payload(value: Payload): Record<string, unknown> {
  return value ?? {};
}

export function toOutboxEntry(entry: GoOutboxEntry): OutboxEntry {
  return {
    eventId: entry.eventId,
    collectionId: entry.collectionId,
    type: mutationType(entry.type),
    key: eventKey(entry.key),
    payload: payload(entry.payload),
    previous: entry.previous ?? null,
    txId: entry.txId,
    clientId: entry.clientId,
    schemaVersion: entry.schemaVersion,
    baseVersion: entry.baseVersion,
    timestamp: entry.timestamp,
    localSeq: entry.localSeq,
    globalSeq: entry.globalSeq,
    sync: entry.sync,
    syncStatus: syncStatus(entry.syncStatus),
    attemptCount: entry.attemptCount,
    lastAttemptAt: entry.lastAttemptAt,
    nextAttemptAt: entry.nextAttemptAt,
    lastError: entry.lastError,
    lastErrorCode: entry.lastErrorCode,
    retryable: entry.retryable,
    compaction: entry.compaction,
    compactedAt: entry.compactedAt,
  };
}

export function toInboxEntry(entry: GoInboxEntry): InboxEntry {
  return {
    eventId: entry.eventId,
    globalSeq: entry.globalSeq,
    collectionId: entry.collectionId,
    type: mutationType(entry.type),
    key: eventKey(entry.key),
    payload: payload(entry.payload),
    previous: entry.previous ?? null,
    clientId: entry.clientId,
    schemaVersion: entry.schemaVersion,
    timestamp: entry.timestamp,
    sync: entry.sync,
    skipped: entry.skipped,
    skipReason: entry.skipReason,
    attemptCount: entry.attemptCount,
    lastError: entry.lastError,
  };
}

export function toDeadLetterEntry(entry: GoDeadLetterEntry): DeadLetterEntry {
  return {
    eventId: entry.eventId,
    collectionId: entry.collectionId,
    type: mutationType(entry.type),
    key: eventKey(entry.key),
    payload: payload(entry.payload),
    previous: entry.previous ?? null,
    txId: entry.txId,
    clientId: entry.clientId,
    schemaVersion: entry.schemaVersion,
    baseVersion: entry.baseVersion,
    timestamp: entry.timestamp,
    localSeq: entry.localSeq,
    globalSeq: entry.globalSeq,
    direction: direction(entry.direction),
    reason: deadLetterReason(entry.reason),
    message: entry.message,
    code: entry.code,
    attemptCount: entry.attemptCount,
    failedAt: entry.failedAt,
  };
}
