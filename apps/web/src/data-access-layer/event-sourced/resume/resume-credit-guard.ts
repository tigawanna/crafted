/* Web's résumé credit check (Firebase claims + Nest wallet), registered into the shared gate. */
import { CREDIT_POLICY } from "@/config/credits";
import { nextCreditsResetAt } from "@/data-access-layer/credits/credits-fallback";
import { clientEnv } from "@/lib/env/client-env";
import { classifyCreditsAccess } from "@/modules/credits/access";
import { authService } from "@/services/auth";
import { creditsControllerCheck } from "@/services/nest/client";
import {
  dispatchOutOfCredits,
  dispatchPremiumRequired,
  setResumeCreditCheck,
  type CreditAction,
  type CreditDenial,
  type CreditGuardResult,
} from "@repo/app-db/resume/credit-gate";

export * from "@repo/app-db/resume/credit-gate";

function creditsBypassed(): boolean {
  return clientEnv.VITE_CREDITS_ENABLED !== "true" || clientEnv.VITE_DESKTOP === "true";
}

/**
 * Pre-flight before a local résumé insert. Anonymous/loading sessions stay
 * local-only and never ping credits. Signed-in free accounts are denied;
 * premium accounts keep offline and RPC-failure fail-open behavior so the
 * server can record a spend or overdraft without losing local work.
 */
async function webResumeCreditCheck(input: {
  action: CreditAction;
  notify?: boolean;
}): Promise<CreditGuardResult> {
  if (creditsBypassed()) return { ok: true };
  const snapshot = authService.getSnapshot();
  const access = classifyCreditsAccess({ snapshot });
  if (access === "free") {
    if (input.notify !== false) dispatchPremiumRequired({ action: input.action });
    return { ok: false, reason: "premium-required", action: input.action };
  }
  if (access === "loading" || access === "anonymous") return { ok: true };
  // Fast claim check: no `creditsAvailable` claim means no credits and no RPC.
  if (!snapshot.claims.creditsAvailable) {
    const denial: CreditDenial = {
      action: input.action,
      available: 0,
      resetsAt: nextCreditsResetAt(),
    };
    if (input.notify !== false) dispatchOutOfCredits({ denial });
    return { ok: false, reason: "insufficient", ...denial };
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) return { ok: true };

  try {
    const { available, resetsAt } = await creditsControllerCheck({
      body: { action: input.action },
    });
    if (available >= CREDIT_POLICY.resumeCost) return { ok: true };

    const denial: CreditDenial = { action: input.action, available, resetsAt };
    if (input.notify !== false) dispatchOutOfCredits({ denial });
    return { ok: false, reason: "insufficient", ...denial };
  } catch {
    return { ok: true };
  }
}

// Importing this module (router.tsx does) turns metering on for web.
setResumeCreditCheck(webResumeCreditCheck);
