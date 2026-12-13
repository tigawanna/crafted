/* One line describing the viewer's credits, from claims and (when readable) the wallet. */
import { classifyCreditsAccess } from "@/modules/credits/access";
import type { AuthSnapshot } from "@/services/auth/types";

export function creditsLabel({
  auth,
  spendEnabled,
  readable,
  available,
  pending,
}: {
  auth: AuthSnapshot;
  spendEnabled: boolean;
  readable: boolean;
  available: number | undefined;
  pending: boolean;
}): string {
  const access = classifyCreditsAccess({ snapshot: auth });
  if (access === "loading") return "Checking access";
  if (access === "anonymous") return "Sign in required";
  if (pending) return "Loading wallet";
  if (readable && available !== undefined) {
    const count = `${available} résumé credit${available === 1 ? "" : "s"}`;
    if (!spendEnabled) return `${count} · spend paused`;
    return count;
  }
  if (access === "premium") return "Allocating wallet";
  if (auth.claims.waitlist) return "Activation pending";
  return "Premium required";
}
