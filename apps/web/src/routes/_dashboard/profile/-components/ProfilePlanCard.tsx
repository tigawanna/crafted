import { hasPremium } from "@/modules/credits/access";
import { AuthSnapshot } from "@/services/auth/types";
import { KeyRound, Layers3, Mailbox, Sparkles } from "lucide-react";
import { ProfileCreditsRow } from "./ProfileCreditsRow";
import { ProfileGroup, ProfileRow } from "./ProfileFields";
import { ProfileWaitlistInvite } from "./ProfileWaitlistInvite";

export function profilePlan({
  auth,
  role,
}: {
  auth: AuthSnapshot;
  role: string | null;
}): "Admin" | "Premium" | "Free" {
  if (auth.claims.appRole === "admin" || role === "admin") return "Admin";
  if (hasPremium({ snapshot: auth })) return "Premium";
  return "Free";
}

export function ProfilePlanCard({ auth, plan }: { auth: AuthSnapshot; plan: string }) {
  const premium = hasPremium({ snapshot: auth });
  const showWaitlist = auth.status === "authenticated";

  return (
    <>
      <ProfileGroup icon={Sparkles} title="Plan & credits">
        <ProfileRow icon={Sparkles} label="Plan" value={plan} />
        <ProfileRow
          icon={KeyRound}
          label="Premium source"
          value={formatPremiumSource({ source: auth.claims.premium?.source ?? null })}
        />
        <ProfileRow icon={Layers3} label="Premium tier" value={auth.claims.premium?.tier ?? "—"} />
        <ProfileRow
          icon={Mailbox}
          label="Waitlist"
          value={waitlistLabel({ waitlisted: auth.claims.waitlist, premium })}
        />
        <ProfileCreditsRow auth={auth} />
      </ProfileGroup>
      {showWaitlist ? (
        <ProfileWaitlistInvite emailVerified={auth.user?.emailVerified === true} />
      ) : null}
    </>
  );
}

function waitlistLabel({ waitlisted, premium }: { waitlisted: boolean; premium: boolean }): string {
  if (!waitlisted) return "Not joined";
  if (premium) return "Joined · Pro active";
  return "Joined · pending";
}

function formatPremiumSource({
  source,
}: {
  source: "waitlist" | "purchase" | "admin" | null;
}): string {
  if (source === "waitlist") return "Waitlist";
  if (source === "purchase") return "Purchase";
  if (source === "admin") return "Admin";
  return "—";
}
