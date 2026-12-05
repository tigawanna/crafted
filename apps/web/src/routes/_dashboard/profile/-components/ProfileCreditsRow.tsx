import { creditWalletQueryOptions } from "@/data-access-layer/credits/credits-query-options";
import { clientEnv } from "@/lib/env/client-env";
import { canReadCredits, classifyCreditsAccess } from "@/modules/credits/access";
import { AuthSnapshot } from "@/services/auth/types";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Coins } from "lucide-react";
import { ProfileRow } from "./ProfileFields";

export function ProfileCreditsRow({ auth }: { auth: AuthSnapshot }) {
  const spendEnabled = clientEnv.VITE_CREDITS_ENABLED === "true";
  const readable = canReadCredits({ snapshot: auth });
  const {
    data: wallet,
    isPending,
    isFetching,
  } = useQuery({
    ...creditWalletQueryOptions({ userId: auth.user?.id ?? null, enabled: readable }),
  });

  const value = creditsLabel({
    auth,
    spendEnabled,
    readable,
    available: wallet?.available,
    pending: readable && (isPending || isFetching) && wallet === undefined,
  });

  return (
    <ProfileRow
      icon={Coins}
      label="Credits"
      value={value}
      action={
        <span className="ml-auto flex items-center gap-3 text-sm">
          <span className="text-muted-foreground">{value}</span>
          {spendEnabled ? (
            <Link className="text-primary underline" to="/credits">
              View →
            </Link>
          ) : null}
        </span>
      }
    />
  );
}

function creditsLabel({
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
