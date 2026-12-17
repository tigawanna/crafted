import type { AppStatusReport } from "@repo/isomorphic/agentic/tool-schemas/settings/index";
import type { SyncRaw } from "../provider.ts";
import { formatAgo, plural } from "./format.ts";

const STALE_MS = 24 * 60 * 60 * 1000;

export function syncReport({ raw, now }: { raw: SyncRaw; now: number }): AppStatusReport {
  const facts = {
    on: raw.backendId !== null,
    syncing: raw.isSyncing,
    synced: raw.isSynced,
    waitingToSend: raw.pendingCount,
    failedToSend: raw.failedCount,
    refusedByServer: raw.deadLetterCount,
    lastSyncAt: raw.lastSyncAt,
    lastError: raw.lastError,
  };
  if (raw.backendId === null) {
    return {
      area: "sync",
      summary: ["Sync is off: everything stays on this device. Turn it on in Settings → Sync."],
      issues: [],
      facts,
    };
  }
  const summary: string[] = [];
  const issues: string[] = [];
  const last = raw.lastSyncAt === null ? "never" : formatAgo({ at: raw.lastSyncAt, now });
  if (raw.isSyncing) summary.push("Syncing right now.");
  else if (raw.isSynced) summary.push(`Everything is synced (last sync ${last}).`);
  else summary.push(`Last sync ${last}.`);
  if (raw.pendingCount > 0) {
    summary.push(
      `${plural({ count: raw.pendingCount, one: "change", many: "changes" })} waiting to send.`,
    );
  }
  if (raw.deadLetterCount > 0) {
    issues.push(
      `The server refused ${plural({ count: raw.deadLetterCount, one: "change", many: "changes" })}; review them on the Sync events page.`,
    );
  }
  if (raw.failedCount > 0) {
    issues.push(
      `${plural({ count: raw.failedCount, one: "change", many: "changes" })} failed to send and will retry.`,
    );
  }
  if (raw.lastError) issues.push(`Last sync error: ${raw.lastError}`);
  if (raw.lastSyncAt !== null && now - raw.lastSyncAt > STALE_MS && !raw.isSynced) {
    issues.push(`No successful sync since ${last}.`);
  }
  return { area: "sync", summary, issues, facts };
}
