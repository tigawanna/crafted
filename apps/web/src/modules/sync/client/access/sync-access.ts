/* Sync preflight: ask the server once per slot whether this user may sync, before any upload. */
import { NEST_API_ORIGIN } from "@/lib/env/client-env";
import { authService } from "@/services/auth";
import { syncAuthHeaders } from "../sync-jwt";
import { nextSlotAt } from "../sync-slot";

const ACCESS_URL = `${NEST_API_ORIGIN}/api/sync/access`;

export type SyncAccessReason = "EMAIL_UNVERIFIED" | "PREMIUM_REQUIRED" | "CREDITS_OVERDRAWN";
/** Résumés held on the server against the plan's limit: the user's credit balance. */
export type ResumeUsage = { used: number; limit: number };
export type SyncAccess = {
  allowed: boolean;
  reason: SyncAccessReason | null;
  /** Null when refused, or from a server that does not count résumés. */
  resumes: ResumeUsage | null;
};

const REASON_MESSAGES: Record<SyncAccessReason, string> = {
  EMAIL_UNVERIFIED: "Verify your email to sync.",
  PREMIUM_REQUIRED: "Sync is part of premium. Join the waitlist to get it.",
  CREDITS_OVERDRAWN: "You're out of credits this month. Sync resumes when credits do.",
};

export function syncAccessMessage({ reason }: { reason: SyncAccessReason }) {
  return REASON_MESSAGES[reason];
}

/**
 * Thrown instead of sending when the preflight says no. It has no HTTP
 * `status` on purpose: event-sourced-collection then treats it like the
 * server being unreachable and keeps each event's retry budget, so a refused
 * user's outbox waits instead of sliding into the dead letter.
 */
export class SyncAccessDeniedError extends Error {
  readonly reason: SyncAccessReason;
  constructor({ reason }: { reason: SyncAccessReason }) {
    super(REASON_MESSAGES[reason]);
    this.name = "SyncAccessDeniedError";
    this.reason = reason;
  }
}

type Cached = { userId: string; access: SyncAccess; expiresAt: number };

let cached: Cached | null = null;
let inFlight: Promise<SyncAccess> | null = null;
const listeners = new Set<() => void>();

function publish(next: Cached | null) {
  cached = next;
  for (const listener of listeners) listener();
}

/** The last answer for the signed-in user, or null before the first check. */
export function getSyncAccessSnapshot(): SyncAccess | null {
  const userId = authService.getSnapshot().user?.id;
  return cached && cached.userId === userId ? cached.access : null;
}

export function subscribeSyncAccess(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Forget the answer, so "Sync now" right after an upgrade asks again. */
export function resetSyncAccess() {
  publish(null);
}

function readResumeUsage(value: unknown): ResumeUsage | null {
  if (value == null || typeof value !== "object") return null;
  if (!("used" in value) || !("limit" in value)) return null;
  if (typeof value.used !== "number" || typeof value.limit !== "number") return null;
  return { used: value.used, limit: value.limit };
}

async function fetchAccess(): Promise<SyncAccess> {
  const response = await fetch(ACCESS_URL, {
    method: "GET",
    credentials: "include",
    headers: await syncAuthHeaders({ extra: { Accept: "application/json" } }),
  });
  // A server without the preflight (older deploy) still enforces on push.
  if (response.status === 404) return { allowed: true, reason: null, resumes: null };
  if (!response.ok) throw new Error(`Sync access check failed (${response.status})`);
  const body: unknown = await response.json();
  if (body == null || typeof body !== "object" || !("allowed" in body)) {
    throw new Error("Sync access check failed: invalid response");
  }
  if (body.allowed === true) {
    const resumes = "resumes" in body ? readResumeUsage(body.resumes) : null;
    return { allowed: true, reason: null, resumes };
  }
  const reason = "reason" in body ? body.reason : null;
  if (reason === "EMAIL_UNVERIFIED" || reason === "CREDITS_OVERDRAWN") {
    return { allowed: false, reason, resumes: null };
  }
  return { allowed: false, reason: "PREMIUM_REQUIRED", resumes: null };
}

/** Asks the server now, whatever is cached. Concurrent callers share one request. */
async function loadAccess({ userId }: { userId: string }): Promise<SyncAccess> {
  inFlight ??= fetchAccess().finally(() => {
    inFlight = null;
  });
  const access = await inFlight;
  publish({ userId, access, expiresAt: nextSlotAt() });
  return access;
}

/** The current balance, straight from the server. Null when signed out or refused. */
export async function refreshResumeUsage(): Promise<ResumeUsage | null> {
  const userId = authService.getSnapshot().user?.id;
  if (!userId) return null;
  const { resumes } = await loadAccess({ userId });
  return resumes;
}

/**
 * Resolves when this user may sync; throws `SyncAccessDeniedError` when not.
 * One request per user per slot: the answer is kept until the next slot
 * starts, and concurrent callers (push, pull, compaction) share one request.
 */
export async function ensureSyncAllowed(): Promise<void> {
  const userId = authService.getSnapshot().user?.id;
  if (!userId) return; // signed out: the engine's own gate stops sync
  const fresh = cached && cached.userId === userId && cached.expiresAt > Date.now();
  if (!fresh) await loadAccess({ userId });
  const access = cached?.access;
  if (access && !access.allowed && access.reason) {
    throw new SyncAccessDeniedError({ reason: access.reason });
  }
}
