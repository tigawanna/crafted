/* Opens the desktop AppDb once and hands it, with the signed-in owner, to shared components. */
import type { AppDb } from "@repo/app-db/collections/types";
import { AppDbProvider } from "@repo/app-db/react";
import { RouterPendingComponent } from "@repo/libs/tanstack/router/RouterPendingComponent";
import { useEffect, useState, type ReactNode } from "react";
import { useDesktopAuth } from "@/services/auth/use-desktop-auth";
import { openDesktopDb } from "./open-desktop-db";

type OpenState = { db: AppDb; error: null } | { db: null; error: Error | null };

export function DesktopDbProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<OpenState>({ db: null, error: null });
  // New rows get the signed-in Firebase uid as owner, like web; rows written
  // while signed out stay ownerless and the Go push stamps them (store/owner.go).
  const userId = useDesktopAuth().user?.uid ?? null;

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
  return (
    <AppDbProvider db={state.db} userId={userId} ownerlessResumes>
      {children}
    </AppDbProvider>
  );
}
