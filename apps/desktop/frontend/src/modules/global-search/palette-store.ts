/* Whether the Ctrl+K palette is open, and what it opened with. A tiny external
   store, so the title bar trigger, the dashboard and the shortcuts can all open
   the one palette the shell mounts. */
import { useSyncExternalStore } from "react";

export type PaletteState = { open: boolean; query: string };

let state: PaletteState = { open: false, query: "" };
const listeners = new Set<() => void>();

function set({ next }: { next: PaletteState }) {
  state = next;
  for (const listener of listeners) listener();
}

/** Opens the palette. A query starting with ">" opens it on commands. */
export function openPalette({ query = "" }: { query?: string } = {}) {
  set({ next: { open: true, query } });
}

export function closePalette() {
  set({ next: { open: false, query: "" } });
}

export function usePaletteState() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}
