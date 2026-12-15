/* Which tabs stay mounted: the shown one plus the most recently used, up to MAX_ALIVE. */
import type { AnyRouter } from "@tanstack/react-router";
import { tabKey } from "@/modules/desktop-shell/tabs-state";

export const MAX_ALIVE = 5;

export type AliveState = {
  /** Mounted tab keys, in DOM order. */
  alive: string[];
  /** Tab key → the tick it was last shown. */
  lastUsed: Record<string, number>;
};

/** Tab key of the leaf match, or null before the first route renders. */
export function leafTabKey({ matches }: { matches: readonly { pathname: string }[] }) {
  const leaf = matches[matches.length - 1];
  return leaf ? tabKey({ path: leaf.pathname }) : null;
}

/**
 * The tab the router is showing. It follows the committed matches, not the
 * location: the location moves as soon as a navigation starts, while the old
 * route is still on screen, and the matches only switch when the new route renders.
 */
export function shownTabKey({ router }: { router: AnyRouter }) {
  return leafTabKey({ matches: router.stores.matches.get() });
}

/** The next alive list for `current`, evicting the least recently used. Pure. */
export function nextAlive({
  state,
  current,
  openKeys,
  tick,
  max = MAX_ALIVE,
}: {
  state: AliveState;
  current: string;
  openKeys: ReadonlySet<string>;
  tick: number;
  max?: number;
}): AliveState {
  const lastUsed = { ...state.lastUsed, [current]: tick };
  // Keep the DOM order stable: moving a mounted pane would remount it.
  let alive = state.alive.filter((key) => key === current || openKeys.has(key));
  if (!alive.includes(current)) alive = [...alive, current];
  while (alive.length > max) {
    const oldest = alive.reduce((a, b) => ((lastUsed[b] ?? 0) < (lastUsed[a] ?? 0) ? b : a));
    alive = alive.filter((key) => key !== oldest);
  }
  const kept = Object.fromEntries(Object.entries(lastUsed).filter(([key]) => alive.includes(key)));
  return { alive, lastUsed: kept };
}
