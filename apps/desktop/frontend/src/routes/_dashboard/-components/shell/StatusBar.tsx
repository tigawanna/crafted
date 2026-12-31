/* Slim editor-style footer: sync state and background work on the left, the
   account on the right. Items are quiet until they have something to say. */
import { desktopDbPersists } from "@/data-access-layer/app-db/open-desktop-db";
import { useCanSync } from "@/modules/sync/sync-target";
import { desktopAuth, Status } from "@/services/auth/desktop-auth";
import { useDesktopAuth } from "@/services/auth/use-desktop-auth";
import { KeyRound, UserRound } from "lucide-react";
import { AgentItem } from "./AgentItem";
import { BackgroundTasksItem } from "./BackgroundTasksItem";
import { PerfItem } from "./PerfItem";
import { SyncItem } from "./SyncItem";
import { VersionItem } from "./VersionItem";

const itemClass =
  "inline-flex h-5 items-center gap-1.5 rounded-sm px-1.5 whitespace-nowrap hover:bg-base-content/10 hover:text-base-content";

function AccountItem() {
  const session = useDesktopAuth();
  // A custom sync server has its own token, so signing in is not about sync then.
  const { custom } = useCanSync();
  let signInLabel = custom ? "Sign in" : "Sign in to sync";
  if (session.pending) signInLabel = "Finish in your browser…";
  if (session.status === Status.StatusAuthenticated) {
    return (
      <span className="inline-flex items-center gap-1.5 px-1.5" title="Signed in">
        <UserRound className="size-3" aria-hidden />
        <span>{session.user?.email ?? "Signed in"}</span>
      </span>
    );
  }
  return (
    <button
      type="button"
      className={itemClass}
      data-test="desktop-status-sign-in"
      disabled={session.status === Status.StatusLoading || session.pending}
      onClick={() => void desktopAuth.startSignIn({ useLoopback: false }).catch(() => undefined)}
    >
      <KeyRound className="size-3" aria-hidden />
      <span>{signInLabel}</span>
    </button>
  );
}

export function StatusBar() {
  const desktop = desktopDbPersists();
  return (
    <footer
      aria-label="Status"
      data-test="desktop-statusbar"
      className="flex h-6 shrink-0 items-center justify-between gap-3 border-t border-base-content/10 bg-base-200 px-1.5 text-[11px] text-base-content/60"
    >
      <div className="flex min-w-0 items-center gap-0.5">
        {desktop ? (
          <SyncItem itemClass={itemClass} />
        ) : (
          <span className="px-1.5">Browser preview · in-memory data</span>
        )}
        {desktop ? <AgentItem itemClass={itemClass} /> : null}
        {desktop ? <BackgroundTasksItem itemClass={itemClass} /> : null}
      </div>
      <div className="flex min-w-0 items-center gap-0.5">
        {desktop ? <PerfItem itemClass={itemClass} /> : null}
        {desktop ? <AccountItem /> : null}
        {desktop ? <VersionItem itemClass={itemClass} /> : null}
      </div>
    </footer>
  );
}
