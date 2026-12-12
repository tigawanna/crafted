import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { hasPremium } from "@/modules/credits/access";
import { PROFILE_WAITLIST_HASH } from "@/modules/waitlist/claim";
import { ClaimWaitlistButton } from "@/routes/-components/waitlist/ClaimWaitlistButton";
import { WaitlistJoinDialog } from "@/routes/-components/waitlist/WaitlistJoinDialog";
import { useAuth } from "@/services/auth/use-auth";
import { useLocation } from "@tanstack/react-router";
import { MailPlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { WaitlistStep } from "./WaitlistStep";

export function ProfileWaitlistInvite({ emailVerified }: { emailVerified: boolean }) {
  const [joinOpen, setJoinOpen] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const auth = useAuth();
  const hash = useLocation({
    select: (location) => location.hash.replace(/^#/, ""),
  });
  const highlighted = hash === PROFILE_WAITLIST_HASH;
  const joined = auth.claims.waitlist || hasPremium({ snapshot: auth });
  const claimed = hasPremium({ snapshot: auth });

  useEffect(() => {
    if (!highlighted) return;
    sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlighted]);

  return (
    <>
      <section
        ref={sectionRef}
        id={PROFILE_WAITLIST_HASH}
        data-test="profile-waitlist-section"
        className={cn(
          "relative overflow-hidden rounded-2xl px-5 py-5 ring-1 transition-[box-shadow,background-color]",
          highlighted
            ? "bg-primary/12 ring-primary/45 shadow-[0_0_0_4px] shadow-primary/15"
            : "bg-primary/[0.07] ring-primary/20",
        )}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute -right-8 -top-10 size-36 rounded-full bg-primary/10 blur-2xl"
        />
        <div className="relative space-y-3">
          <div className="space-y-1">
            <p className="text-primary text-xs font-medium tracking-[0.16em] uppercase">
              Promotional Pro
            </p>
            <h3 className="text-base font-semibold tracking-tight">
              {highlighted
                ? "No waitlist seat for this email yet"
                : "Activate Pro credits from the waitlist"}
            </h3>
            <p className="text-muted-foreground max-w-lg text-sm leading-relaxed">
              {highlighted
                ? "Join with this account email first. After you are on the list, activate credits here so hosted AI can see the Postgres wallet."
                : "Firebase badges can look Premium while the server wallet is missing. Join with this email, then activate credits after the address is verified."}
            </p>
          </div>
          <ol className="grid gap-2 sm:grid-cols-2">
            <WaitlistStep
              step={1}
              title="Join"
              detail="Add this email to the waitlist."
              done={joined}
              active={highlighted && !joined}
              action={
                joined ? null : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="text-primary hover:bg-primary/10"
                    aria-label="Join the waitlist"
                    data-test="profile-waitlist-join"
                    onClick={() => setJoinOpen(true)}
                  >
                    <MailPlus className="size-3.5" aria-hidden />
                  </Button>
                )
              }
            />
            <WaitlistStep
              step={2}
              title="Claim"
              detail={
                emailVerified
                  ? "Link the seat to this account."
                  : "Verify email, then claim the seat."
              }
              done={claimed}
              active={joined && !claimed}
              action={claimed ? null : <ClaimWaitlistButton always appearance="icon" />}
            />
          </ol>
        </div>
      </section>
      <WaitlistJoinDialog open={joinOpen} onOpenChange={setJoinOpen} source="dashboard" />
    </>
  );
}
