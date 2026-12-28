/* Host-neutral context: shared components read `db` from here; each host decides what backs it. */
import { createContext, useContext, type ReactNode } from "react";
import type { AppDb } from "../collections/types";

type AppDbContextValue = { db: AppDb; userId: string | null; ownerlessResumes: boolean };

const AppDbContext = createContext<AppDbContextValue | null>(null);

type AppDbProviderProps = {
  db: AppDb;
  /** Owner stamped on new rows (`userId`). Null when signed out or not yet known. */
  userId?: string | null;
  /**
   * Let signed-out users create and clone résumés. Only for hosts that fill in
   * the empty owner before syncing (desktop: `internal/store/owner.go`).
   */
  ownerlessResumes?: boolean;
  children: ReactNode;
};

/**
 * Provides an opened {@link AppDb} to shared components. The host opens it
 * (web: OPFS, desktop: Go SQLite, Storybook/tests: memory) and renders this
 * only once the DB is ready.
 */
export function AppDbProvider({
  db,
  userId = null,
  ownerlessResumes = false,
  children,
}: AppDbProviderProps) {
  return <AppDbContext value={{ db, userId, ownerlessResumes }}>{children}</AppDbContext>;
}

function useAppDbContext() {
  const ctx = useContext(AppDbContext);
  if (!ctx) {
    throw new Error("useAppDb must be used within an AppDbProvider");
  }
  return ctx;
}

/** The nearest {@link AppDbProvider}'s database. Throws outside one. */
export function useAppDb(): AppDb {
  return useAppDbContext().db;
}

/** Owner id for rows this device creates; null for local-only rows. */
export function useAppDbUserId(): string | null {
  return useAppDbContext().userId;
}

/** Whether this user may add a résumé: signed in, or on a host that allows ownerless ones. */
export function useCanAddResume(): boolean {
  const { userId, ownerlessResumes } = useAppDbContext();
  return Boolean(userId) || ownerlessResumes;
}
