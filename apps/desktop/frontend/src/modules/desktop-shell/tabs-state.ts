/* Editor-style tabs for the desktop shell, as pure state transitions.
   A tab is a location (pathname + search). Opening a location that already has
   a tab activates it, so tabs behave like open files. Pinned tabs sit at the
   front and survive "Close others" / "Close all". */

export type ShellTab = {
  id: string;
  /** Pathname plus search string, e.g. "/resumes/abc?tab=ai". */
  path: string;
  pinned: boolean;
};

export type TabsState = {
  tabs: ShellTab[];
  activeId: string | null;
  /** Recently closed paths, newest last, for "Reopen closed tab". */
  closed: string[];
};

const MAX_CLOSED = 20;

export const emptyTabsState: TabsState = { tabs: [], activeId: null, closed: [] };

/** Two locations share a tab when their pathnames match; search is ignored. */
export function tabKey({ path }: { path: string }): string {
  const pathname = path.split(/[?#]/)[0] || "/";
  return pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
}

let idCounter = 0;
function newTabId(): string {
  idCounter += 1;
  return `t${Date.now().toString(36)}${idCounter.toString(36)}`;
}

function pinnedCount({ tabs }: { tabs: ShellTab[] }): number {
  return tabs.filter((tab) => tab.pinned).length;
}

export function activeTab({ state }: { state: TabsState }): ShellTab | undefined {
  return state.tabs.find((tab) => tab.id === state.activeId);
}

export function findTabByPath({ state, path }: { state: TabsState; path: string }) {
  const key = tabKey({ path });
  return state.tabs.find((tab) => tabKey({ path: tab.path }) === key);
}

/** Activates the tab for `path`, adding it after the active tab when missing. */
export function openPath({ state, path }: { state: TabsState; path: string }): TabsState {
  const existing = findTabByPath({ state, path });
  if (existing) {
    if (existing.path === path && state.activeId === existing.id) return state;
    const tabs = state.tabs.map((tab) => (tab.id === existing.id ? { ...tab, path } : tab));
    return { ...state, tabs, activeId: existing.id };
  }
  const tab: ShellTab = { id: newTabId(), path, pinned: false };
  const activeIndex = state.tabs.findIndex((item) => item.id === state.activeId);
  const tabs = [...state.tabs];
  tabs.splice(Math.max(activeIndex + 1, pinnedCount({ tabs })), 0, tab);
  return { ...state, tabs, activeId: tab.id };
}

/** Closes the tabs in `ids`; the active one hands over to its right neighbour, else left. */
export function closeTabs({ state, ids }: { state: TabsState; ids: ReadonlySet<string> }) {
  const removed = state.tabs.filter((tab) => ids.has(tab.id));
  if (removed.length === 0) return state;
  const remaining = state.tabs.filter((tab) => !ids.has(tab.id));
  let activeId = state.activeId;
  if (activeId && ids.has(activeId)) {
    const index = state.tabs.findIndex((tab) => tab.id === activeId);
    const right = state.tabs.slice(index + 1).find((tab) => !ids.has(tab.id));
    const left = state.tabs
      .slice(0, index)
      .reverse()
      .find((tab) => !ids.has(tab.id));
    activeId = (right ?? left)?.id ?? null;
  }
  const closed = [...state.closed, ...removed.map((tab) => tab.path)].slice(-MAX_CLOSED);
  return { tabs: remaining, activeId, closed };
}

export function closeTab({ state, id }: { state: TabsState; id: string }): TabsState {
  return closeTabs({ state, ids: new Set([id]) });
}

/** Closes every unpinned tab except `id`, and shows `id`. */
export function closeOtherTabs({ state, id }: { state: TabsState; id: string }): TabsState {
  const ids = new Set(state.tabs.filter((tab) => !tab.pinned && tab.id !== id).map((t) => t.id));
  const next = closeTabs({ state, ids });
  return state.tabs.some((tab) => tab.id === id) ? { ...next, activeId: id } : next;
}

export function closeTabsToRight({ state, id }: { state: TabsState; id: string }): TabsState {
  const index = state.tabs.findIndex((tab) => tab.id === id);
  if (index < 0) return state;
  const ids = new Set(state.tabs.filter((tab, i) => i > index && !tab.pinned).map((t) => t.id));
  return closeTabs({ state, ids });
}

export function closeAllTabs({ state }: { state: TabsState }): TabsState {
  return closeTabs({ state, ids: new Set(state.tabs.filter((t) => !t.pinned).map((t) => t.id)) });
}

/** Pins to the end of the pinned group, or unpins to the start of the rest. */
export function togglePin({ state, id }: { state: TabsState; id: string }): TabsState {
  const tab = state.tabs.find((item) => item.id === id);
  if (!tab) return state;
  const rest = state.tabs.filter((item) => item.id !== id);
  rest.splice(pinnedCount({ tabs: rest }), 0, { ...tab, pinned: !tab.pinned });
  return { ...state, tabs: rest };
}

/** Moves a tab to `toIndex`, keeping it inside its pinned or unpinned group. */
export function moveTab({ state, id, toIndex }: { state: TabsState; id: string; toIndex: number }) {
  const from = state.tabs.findIndex((tab) => tab.id === id);
  const tab = state.tabs[from];
  if (!tab) return state;
  const rest = state.tabs.filter((item) => item.id !== id);
  const pins = pinnedCount({ tabs: rest });
  const target = tab.pinned
    ? Math.min(Math.max(toIndex, 0), pins)
    : Math.min(Math.max(toIndex, pins), rest.length);
  if (target === from) return state;
  rest.splice(target, 0, tab);
  return { ...state, tabs: rest };
}

/** The tab `offset` steps from the active one, wrapping around. */
export function cycleTab({ state, offset }: { state: TabsState; offset: number }) {
  const length = state.tabs.length;
  if (length === 0) return undefined;
  const index = Math.max(
    state.tabs.findIndex((tab) => tab.id === state.activeId),
    0,
  );
  return state.tabs[(((index + offset) % length) + length) % length];
}

/** Takes the newest closed path that has no open tab. */
export function popClosed({ state }: { state: TabsState }) {
  const closed = [...state.closed];
  while (closed.length > 0) {
    const path = closed.pop();
    if (path && !findTabByPath({ state, path })) return { state: { ...state, closed }, path };
  }
  return { state: { ...state, closed }, path: null };
}
