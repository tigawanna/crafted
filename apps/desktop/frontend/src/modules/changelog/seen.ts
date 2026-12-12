/* Remembers which release notes were read, for the Help menu's "new" dot.
   useChangelogUnseen() re-renders readers when the notes are marked read. */
import { useSyncExternalStore } from "react";
import { CHANGELOG } from "./releases";

const SEEN_KEY = "cravfted-desktop-changelog-seen";
const listeners = new Set<() => void>();

export function latestReleaseId(): string {
  return CHANGELOG[0]?.id ?? "";
}

function readUnseen(): boolean {
  const latest = latestReleaseId();
  if (!latest) return false;
  try {
    return localStorage.getItem(SEEN_KEY) !== latest;
  } catch {
    return false;
  }
}

export function markChangelogSeen(): void {
  try {
    localStorage.setItem(SEEN_KEY, latestReleaseId());
  } catch {
    // The dot simply shows again next launch.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useChangelogUnseen(): boolean {
  return useSyncExternalStore(subscribe, readUnseen, () => false);
}
