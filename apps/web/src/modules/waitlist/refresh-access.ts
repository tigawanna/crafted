import { authService } from "@/services/auth";

const RETRY_DELAYS_MS = [0, 300, 700, 1200, 2000];

function waitlistAccessReady({
  snapshot,
  requireCredits,
}: {
  snapshot: ReturnType<typeof authService.getSnapshot>;
  requireCredits: boolean;
}) {
  if (requireCredits) {
    return snapshot.claims.creditsAvailable === true && snapshot.claims.premium !== null;
  }
  return snapshot.claims.waitlist === true || snapshot.claims.premium !== null;
}

/** Force-refresh the ID token until waitlist/premium claims appear. */
export async function refreshWaitlistAccess({
  requireCredits = false,
}: {
  requireCredits?: boolean;
} = {}) {
  for (const [_, delayMs] of RETRY_DELAYS_MS.entries()) {
    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    await authService.refreshClaims();
    const snapshot = authService.getSnapshot();
    if (waitlistAccessReady({ snapshot, requireCredits })) return;
  }
}
