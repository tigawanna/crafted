/* Opens the desktop AppDb once and hands it to shared components through AppDbProvider. */
import type { AppDb } from "@repo/app-db/collections/types";
import { AppDbProvider } from "@repo/app-db/react";
import { RouterPendingComponent } from "@repo/libs/tanstack/router/RouterPendingComponent";
import { useEffect, useState, type ReactNode } from "react";
import { openDesktopDb } from "./open-desktop-db";

type OpenState = { db: AppDb; error: null } | { db: null; error: Error | null };

export function DesktopDbProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<OpenState>({ db: null, error: null });

  useEffect(() => {
    let active = true;
    openDesktopDb().then(
      (db) => active && setState({ db, error: null }),
      (error: unknown) =>
        active &&
        setState({ db: null, error: error instanceof Error ? error : new Error(String(error)) }),
    );
    return () => {
      active = false;
    };
  }, []);

  if (state.error) throw state.error;
  if (!state.db) return <RouterPendingComponent height="h-dvh" />;
  return <AppDbProvider db={state.db}>{children}</AppDbProvider>;
}
