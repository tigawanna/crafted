/* Résumés the server refused because the plan was full: resend them once there is room. */
import { refreshResumeUsage, type ResumeUsage } from "@/modules/sync/client/access/sync-access";
import type { DeadLetterEntry } from "event-sourced-collection";
import type { AppDb } from "../collection";

/** Failure code from the sync server (`CodeResumeLimit` in apps/go-api). */
export const RESUME_LIMIT_CODE = "RESUME_LIMIT";

type RefusedEvent = Pick<DeadLetterEntry, "eventId" | "key" | "code" | "timestamp">;

/**
 * Which refused events fit now, oldest first. One résumé can have several (it
 * was created, then edited), and they all use the same credit.
 */
export function selectResumesThatFit({
  events,
  usage,
}: {
  events: readonly RefusedEvent[];
  usage: ResumeUsage;
}): string[] {
  let free = usage.limit - usage.used;
  const resumes = new Set<string>();
  const selected: string[] = [];
  const refused = events
    .filter((event) => event.code === RESUME_LIMIT_CODE)
    .sort((a, b) => a.timestamp - b.timestamp);
  for (const event of refused) {
    const key = String(event.key);
    if (!resumes.has(key)) {
      if (free <= 0) continue;
      free -= 1;
      resumes.add(key);
    }
    selected.push(event.eventId);
  }
  return selected;
}

/** Runs after a clean sync. Asks the server only when something was refused. */
export async function retryRefusedResumes({ db }: { db: AppDb }) {
  const events = db.collections.deadletter.toArray;
  if (!events.some((event) => event.code === RESUME_LIMIT_CODE)) return;
  const usage = await refreshResumeUsage();
  if (!usage) return;
  // One at a time: a later edit of a résumé must follow the event that created it.
  for (const eventId of selectResumesThatFit({ events, usage })) {
    await db.retryDeadLetter(eventId);
  }
}
