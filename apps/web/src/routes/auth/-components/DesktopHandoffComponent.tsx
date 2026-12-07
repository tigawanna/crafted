import { Button } from "@/components/ui/button";
import { useAuth } from "@/services/auth/use-auth";
import { AppConfig } from "@/utils/system";
import { desktopHandoffControllerCreateCode } from "@/services/nest/client";
import {
  desktopCallbackUrl,
  desktopCodeChallengeSchema,
  desktopStateSchema,
  isAllowedDesktopRedirect,
} from "@repo/isomorphic/auth/desktop-handoff";
import { unwrapUnknownError } from "@repo/utils/errors";
import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, Laptop, TriangleAlert } from "lucide-react";
import { AuthFormHeader } from "./AuthFormHeader";

type DesktopHandoffProps = {
  codeChallenge: string;
  state: string;
  redirectUri: string;
};

/**
 * Second leg of desktop sign-in: the signed-in browser mints a single-use code
 * bound to the desktop's PKCE challenge, then hands it to the desktop callback
 * (custom scheme or loopback). Nest enforces the same redirect allowlist.
 */
export function DesktopHandoffComponent({
  codeChallenge,
  state,
  redirectUri,
}: DesktopHandoffProps) {
  const auth = useAuth();
  const valid =
    desktopCodeChallengeSchema.safeParse(codeChallenge).success &&
    desktopStateSchema.safeParse(state).success &&
    isAllowedDesktopRedirect({ value: redirectUri, production: import.meta.env.PROD });

  const mutation = useMutation({
    mutationFn: () => desktopHandoffControllerCreateCode({ body: { codeChallenge, redirectUri } }),
    onSuccess({ code }) {
      window.location.assign(desktopCallbackUrl({ redirectUri, code, state }));
    },
  });

  if (!valid) {
    return (
      <div className="flex flex-col gap-4" data-test="desktop-handoff-invalid">
        <AuthFormHeader
          title="This sign-in link is not valid"
          description="Start again from the desktop app. Links from anywhere else are refused."
        />
        <TriangleAlert className="text-warning size-8" aria-hidden />
        <Link to="/" className="btn btn-ghost w-fit">
          Back to {AppConfig.name}
        </Link>
      </div>
    );
  }

  if (mutation.isSuccess) {
    return (
      <div className="flex flex-col gap-4" data-test="desktop-handoff-done">
        <AuthFormHeader
          title="Returning to the desktop app"
          description="You can close this tab once the app shows you as signed in."
        />
        <CheckCircle2 className="text-success size-8" aria-hidden />
        <p className="text-sm text-muted-foreground">
          Nothing happened? The code is single-use and expires in a minute. Start sign-in again from
          the desktop app.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5" data-test="desktop-handoff">
      <AuthFormHeader
        title="Sign in to the desktop app"
        description="Only continue if you just clicked “Sign in” in the desktop app."
      />
      <div className="flex items-center gap-3 rounded-box border border-border/60 p-4">
        <Laptop className="text-primary size-6 shrink-0" aria-hidden />
        <div className="min-w-0 text-sm">
          <p className="text-muted-foreground">Signing in as</p>
          <p className="truncate font-medium">{auth.user?.email ?? auth.user?.name}</p>
        </div>
      </div>
      <Button
        data-test="desktop-handoff-continue"
        disabled={mutation.isPending}
        onClick={() => mutation.mutate()}
      >
        {mutation.isPending ? "Opening the app…" : `Open ${AppConfig.name} desktop`}
      </Button>
      {mutation.isError ? (
        <p className="text-error text-sm" role="alert">
          {unwrapUnknownError(mutation.error).message}
        </p>
      ) : null}
    </div>
  );
}
