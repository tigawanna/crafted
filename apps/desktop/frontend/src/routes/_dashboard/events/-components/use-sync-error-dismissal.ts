/* Which sync error the person dismissed. Module state shared through
   useSyncExternalStore, so the banner and the header icon agree, and the choice
   survives switching tabs. Keyed by the error text: a new error shows again. */
import { useSyncExternalStore } from "react";

let dismissed: string | null = null;
const listeners = new Set<() => void>();

function setDismissed(value: string | null) {
  dismissed = value;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSyncErrorDismissal({ error }: { error: string | null }) {
  const current = useSyncExternalStore(subscribe, () => dismissed);
  return {
    hidden: error !== null && current === error,
    dismiss: () => setDismissed(error),
    show: () => setDismissed(null),
  };
}
