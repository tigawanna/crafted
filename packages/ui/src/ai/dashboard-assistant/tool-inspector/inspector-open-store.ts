/** Whether the dev tool inspector modal is open; shared by every trigger and the Alt+P shortcut. */
import { useSyncExternalStore } from "react";

let open = false;
const listeners = new Set<() => void>();

function set({ next }: { next: boolean }) {
  if (open === next) return;
  open = next;
  for (const listener of listeners) listener();
}

export function openToolInspector() {
  set({ next: true });
}

export function setToolInspectorOpen({ open: next }: { open: boolean }) {
  set({ next });
}

export function toggleToolInspector() {
  set({ next: !open });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getOpen = () => open;

export function useToolInspectorOpen() {
  return useSyncExternalStore(subscribe, getOpen, getOpen);
}
