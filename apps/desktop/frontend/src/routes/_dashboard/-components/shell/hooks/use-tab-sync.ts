/* Every location the shell shows gets a tab. On launch the window opens at
   "/", so the tab that was active last time is reopened instead. */
import { activeTab, openPath, tabKey } from "@/modules/desktop-shell/tabs-state";
import { getTabsState, updateTabs } from "@/modules/desktop-shell/tabs-store";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

export function useTabSync() {
  const navigate = useNavigate();
  const href = useLocation({ select: (location) => location.href });
  const pathname = useLocation({ select: (location) => location.pathname });
  const restored = useRef(false);
  const restoring = useRef<string | null>(null);

  useEffect(() => {
    if (!restored.current) {
      restored.current = true;
      const previous = activeTab({ state: getTabsState() });
      if (pathname === "/" && previous && tabKey({ path: previous.path }) !== "/") {
        restoring.current = previous.path;
        void navigate({ href: previous.path, replace: true });
        return;
      }
    }
    // Don't record the launch "/" while the restore navigation is in flight
    // (StrictMode runs this effect twice on mount).
    if (restoring.current && pathname === "/") return;
    restoring.current = null;
    updateTabs({ change: (state) => openPath({ state, path: href }) });
  }, [href, pathname, navigate]);
}
