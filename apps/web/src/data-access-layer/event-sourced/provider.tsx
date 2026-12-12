/* React context providing the opened event-sourced DB, with OPFS recovery and resync handling. */
import { useEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { useEnsureDb } from "event-sourced-collection/react";
import { AppDbProvider, useAppDb } from "@repo/app-db/react";
import { useViewer } from "@/data-access-layer/auth/viewer";
import { applyManagedSyncGate, setManagedSyncEnabled } from "./app-settings";
import { startBackgroundSync } from "./sync/background-sync";
import { consumeResyncAfterReset } from "./recovery/local-reset";
import {
  db as dbProxy,
  ensureDb,
  isDbClosing,
  subscribeBeforeDbClose,
  type AppDb,
} from "./collection";
import {
  canAutoReloadForOpfsRecovery,
  isOpfsTempDirBusyError,
  reloadForOpfsRecovery,
  toOpfsBusyUserError,
} from "./recovery/opfs-recovery";

declare global {
  interface Window {
    /** Playwright-only handle to the in-browser event-sourced DB. */
    __e2eEventSourcedDb?: AppDb;
  }
}

type EventSourcedDbProviderProps = {
  children: ReactNode;
  /** Shown while OPFS SQLite is opening. Defaults to a minimal loading shell. */
  fallback?: ReactNode;
  /** Shown when `ensureDb()` rejects. Receives the thrown error. */
  errorFallback?: (error: Error) => ReactNode;
};

/**
 * Opens the event-sourced DB once for a subtree, then exposes it via {@link useEventSourcedDb}.
 * Safe under SSR: `ensureDb` only runs in `useEffect` (browser).
 */
export function EventSourcedDbProvider({
  children,
  fallback,
  errorFallback,
}: EventSourcedDbProviderProps) {
  const { viewer } = useViewer();
  const isAuthenticated = Boolean(viewer.user?.id);
  const [closed, setClosed] = useState(false);

  useEffect(
    () =>
      subscribeBeforeDbClose(() => {
        flushSync(() => setClosed(true));
      }),
    [],
  );

  const { ready, error } = useEnsureDb({
    ensureDb,
    deps: [isAuthenticated],
    onReady: (db) => {
      if (isAuthenticated && consumeResyncAfterReset()) {
        setManagedSyncEnabled(db, true, true);
      }
      applyManagedSyncGate(db, isAuthenticated);
      // Background: syncs at once, then on UTC slots; never blocks the shell.
      startBackgroundSync({ db });
      if (import.meta.env.DEV || import.meta.env.VITE_E2E === "true") {
        window.__e2eEventSourcedDb = db;
      }
    },
  });

  const opfsBusy = error !== null && isOpfsTempDirBusyError(error);
  const recovering = opfsBusy && canAutoReloadForOpfsRecovery();

  useEffect(() => {
    if (recovering) reloadForOpfsRecovery();
  }, [recovering]);

  if (error && !recovering) {
    const surfaced = opfsBusy ? toOpfsBusyUserError(error) : error;
    if (errorFallback) {
      return errorFallback(surfaced);
    }
    throw surfaced;
  }

  if (!ready || closed || isDbClosing()) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        {fallback ?? (
          <div data-test="event-sourced-db-loading" className="text-base-content/60 p-4 text-sm">
            Opening local database…
          </div>
        )}
      </div>
    );
  }

  return (
    <AppDbProvider db={dbProxy} userId={viewer.user?.id ?? null}>
      {children}
    </AppDbProvider>
  );
}

/**
 * Web's full event-sourced DB (sync, settings, dead letters) for web-only code.
 * Requires an {@link EventSourcedDbProvider} above it. Shared components use
 * the narrower `useAppDb` from `@repo/app-db/react` instead.
 */
export function useEventSourcedDb(): AppDb {
  useAppDb();
  return dbProxy;
}
