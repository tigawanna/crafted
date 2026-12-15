/* Keeps the most recently used tabs mounted, each inside React's <Activity>.

   Only the visible tab runs: a hidden tab keeps its state (form input, scroll
   inside its own panes) but React unmounts its effects, so it holds no
   subscriptions or timers. Tabs past MAX_ALIVE unmount and start fresh when
   reopened.

   TanStack Router renders only the current location. A hidden tab would
   otherwise re-render as whatever route is now current, so each tab reads the
   router through a proxy whose stores stop updating while it isn't shown. */
import { RouterContextProvider, useRouter, useRouterState } from "@tanstack/react-router";
import { Activity, useState, type ReactNode } from "react";
import { freezeRouter } from "./freeze-router";
import { leafTabKey, nextAlive, shownTabKey, type AliveState } from "./keep-alive-lru";

type Tracked = AliveState & { tick: number; shown: string | null };

export function KeepAliveTabs({
  children,
  openKeys,
}: {
  children: ReactNode;
  openKeys: ReadonlySet<string>;
}) {
  const current =
    useRouterState({ select: (state) => leafTabKey({ matches: state.matches }) }) ?? "/";
  const [tracked, setTracked] = useState<Tracked>({
    alive: [],
    lastUsed: {},
    tick: 0,
    shown: null,
  });
  const tick = tracked.shown === current ? tracked.tick : tracked.tick + 1;
  const next = nextAlive({ state: tracked, current, openKeys, tick });
  // Derived state, stored during render (React re-renders at once). nextAlive
  // is idempotent, so the second render finds nothing to change.
  if (tracked.shown !== current || next.alive.join("\n") !== tracked.alive.join("\n")) {
    setTracked({ ...next, tick, shown: current });
  }

  return (
    <>
      {next.alive.map((key) => (
        <Activity key={key} mode={key === current ? "visible" : "hidden"}>
          <TabRouter tabKey={key}>{children}</TabRouter>
        </Activity>
      ))}
    </>
  );
}

function TabRouter({ tabKey, children }: { tabKey: string; children: ReactNode }) {
  const router = useRouter();
  // Built once per mounted tab: the router and this tab's key never change.
  const [scoped] = useState(() =>
    freezeRouter({ router, isLive: () => shownTabKey({ router }) === tabKey }),
  );
  return <RouterContextProvider router={scoped}>{children}</RouterContextProvider>;
}
