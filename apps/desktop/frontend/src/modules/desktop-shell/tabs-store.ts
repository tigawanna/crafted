/* Holds the open tabs for the session and keeps them in localStorage, so the
   same tabs come back on the next launch. Components read it with useTabs(). */
import { useSyncExternalStore } from "react";
import { z } from "zod";
import { emptyTabsState, tabKey, type ShellTab, type TabsState } from "./tabs-state";

export const TABS_STORAGE_KEY = "cravfted-desktop-tabs";

const tabSchema = z.object({
  id: z.string(),
  path: z.string().startsWith("/"),
  pinned: z.boolean(),
});

const storedSchema = z.object({
  tabs: z.array(z.unknown()).catch([]),
  activeId: z.string().nullable().catch(null),
  closed: z.array(z.unknown()).catch([]),
});

/** Parses stored state defensively; anything malformed is dropped, not fatal. */
export function parseTabsState({ raw }: { raw: string | null }): TabsState {
  if (!raw) return emptyTabsState;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return emptyTabsState;
  }
  const stored = storedSchema.safeParse(json);
  if (!stored.success) return emptyTabsState;
  const seen = new Set<string>();
  const tabs: ShellTab[] = [];
  for (const candidate of stored.data.tabs) {
    const tab = tabSchema.safeParse(candidate);
    if (!tab.success || seen.has(tabKey({ path: tab.data.path }))) continue;
    seen.add(tabKey({ path: tab.data.path }));
    tabs.push(tab.data);
  }
  // Pinned tabs first, whatever order was stored.
  tabs.sort((a, b) => Number(b.pinned) - Number(a.pinned));
  const activeId = tabs.find((tab) => tab.id === stored.data.activeId)?.id ?? tabs[0]?.id ?? null;
  const closed = stored.data.closed
    .filter((path): path is string => typeof path === "string" && path.startsWith("/"))
    .slice(-20);
  return { tabs, activeId, closed };
}

function readStored(): TabsState {
  try {
    return parseTabsState({ raw: localStorage.getItem(TABS_STORAGE_KEY) });
  } catch {
    return emptyTabsState;
  }
}

let state: TabsState = typeof localStorage === "undefined" ? emptyTabsState : readStored();
const listeners = new Set<() => void>();

export function getTabsState(): TabsState {
  return state;
}

/** Applies a change; listeners run only when the state actually changed. */
export function updateTabs({ change }: { change: (current: TabsState) => TabsState }) {
  const next = change(state);
  if (next === state) return;
  state = next;
  try {
    localStorage.setItem(TABS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Tabs still work for this session when storage is unavailable.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useTabs(): TabsState {
  return useSyncExternalStore(subscribe, getTabsState, getTabsState);
}
