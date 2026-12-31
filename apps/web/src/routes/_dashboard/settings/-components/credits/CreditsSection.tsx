/* Settings → Credits. The wallet is fetched only while Settings is open, never on page load elsewhere. */
import { creditWalletQueryOptions } from "@/data-access-layer/credits/credits-query-options";
import { clientEnv } from "@/lib/env/client-env";
import { canReadCredits } from "@/modules/credits/access";
import { useAuth } from "@/services/auth/use-auth";
import type { AuthSnapshot } from "@/services/auth/types";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Coins } from "lucide-react";
import { SettingsSection } from "../SettingsSection";
import { creditsLabel } from "./credits-label";

export function CreditsSection() {
  const auth = useAuth();
  if (!auth.user?.id) return null;

  const spendEnabled = clientEnv.VITE_CREDITS_ENABLED === "true";
  const readable = canReadCredits({ snapshot: auth });
  return (
    <SettingsSection
      id="credits"
      icon={Coins}
      title="Credits"
      description={
        spendEnabled
          ? "Each new résumé uses a credit. Monthly credits reset on the 1st (UTC)."
          : "Nothing uses credits yet. Monthly credits reset on the 1st (UTC)."
      }
      testId="settings-credits-section"
    >
      <CreditsValue auth={auth} spendEnabled={spendEnabled} readable={readable} />
    </SettingsSection>
  );
}

function CreditsValue({
  auth,
  spendEnabled,
  readable,
}: {
  auth: AuthSnapshot;
  spendEnabled: boolean;
  readable: boolean;
}) {
  const { data: wallet, isPending } = useQuery(
    creditWalletQueryOptions({ userId: auth.user?.id ?? null, enabled: readable }),
  );
  const value = creditsLabel({
    auth,
    spendEnabled,
    readable,
    available: wallet?.available,
    pending: readable && isPending,
  });
  return (
    <div className="flex items-center justify-between gap-4 text-sm">
      <span data-test="settings-credits-value">{value}</span>
      {readable ? (
        <Link className="text-primary underline-offset-4 hover:underline" to="/credits">
          History →
        </Link>
      ) : null}
    </div>
  );
}
