import { Button } from "@/components/ui/button";
import { desktopAuth, Status } from "@/services/auth/desktop-auth";
import { useDesktopAuth } from "@/services/auth/use-desktop-auth";
import { unwrapUnknownError } from "@repo/utils/errors";
import { useMutation } from "@tanstack/react-query";
import { KeyRound, LogOut } from "lucide-react";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

/** Sign-in state for the desktop shell: start, wait for the browser, or sign out. */
export function AccountCard() {
  const session = useDesktopAuth();
  const signIn = useMutation({
    mutationFn: ({ useLoopback }: { useLoopback: boolean }) =>
      desktopAuth.startSignIn({ useLoopback }),
    onError(err: unknown) {
      toast.error("Could not open the browser", { description: unwrapUnknownError(err).message });
    },
  });
  const signOut = useMutation({ mutationFn: () => desktopAuth.signOut() });

  // Announce a completed browser sign-in (pending → authenticated), not a restore.
  const wasPending = useRef(false);
  useEffect(() => {
    if (wasPending.current && session.status === Status.StatusAuthenticated) {
      toast.success("Signed in", { description: session.user?.email ?? undefined });
    }
    wasPending.current = session.pending;
  }, [session]);

  if (session.status === Status.StatusLoading) {
    return <section className="rounded-box border border-border/60 p-4">Checking sign-in…</section>;
  }

  if (session.status === Status.StatusAuthenticated) {
    return (
      <section className="flex items-center gap-3 rounded-box border border-border/60 p-4">
        <div className="min-w-0 flex-1 text-sm">
          <p className="text-muted-foreground">Signed in as</p>
          <p className="truncate font-medium">{session.user?.email ?? "your account"}</p>
          {session.persistent ? null : (
            <p className="text-warning text-xs">
              No system keychain found: you will be signed out when the app closes.
            </p>
          )}
        </div>
        <Button
          variant="ghost"
          data-test="desktop-sign-out"
          disabled={signOut.isPending}
          onClick={() => signOut.mutate()}
        >
          <LogOut className="size-4" /> Sign out
        </Button>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3 rounded-box border border-border/60 p-4">
      <p className="text-sm text-muted-foreground">
        Sign in to sync and use AI. Editing works offline without an account.
      </p>
      {session.pending ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>
            Finish signing in in your browser
            {session.deepLinks ? "…" : ". It will come back here on its own."}
          </span>
          <Button variant="ghost" size="sm" onClick={() => void desktopAuth.cancelSignIn()}>
            Cancel
          </Button>
          <Button
            variant="link"
            size="sm"
            data-test="desktop-sign-in-loopback"
            onClick={() => signIn.mutate({ useLoopback: true })}
          >
            Browser didn't return? Try again another way
          </Button>
        </div>
      ) : (
        <Button
          className="w-fit"
          data-test="desktop-sign-in"
          disabled={signIn.isPending}
          onClick={() => signIn.mutate({ useLoopback: false })}
        >
          <KeyRound className="size-4" /> Sign in with your browser
        </Button>
      )}
      {session.error ? (
        <p className="text-error text-sm" role="alert">
          {session.error}
        </p>
      ) : null}
    </section>
  );
}
