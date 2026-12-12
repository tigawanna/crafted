/* Everything the menu bar, tab strip and keyboard shortcuts can do. */
import { useSidebar } from "@/components/ui/sidebar";
import { desktopDbPersists } from "@/data-access-layer/app-db/open-desktop-db";
import {
  activeTab,
  closeAllTabs,
  closeOtherTabs,
  closeTab,
  closeTabs,
  closeTabsToRight,
  cycleTab,
  moveTab,
  popClosed,
  tabKey,
  togglePin,
  type ShellTab,
  type TabsState,
} from "@/modules/desktop-shell/tabs-state";
import { getTabsState, updateTabs } from "@/modules/desktop-shell/tabs-store";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { Application } from "@wailsio/runtime";

export type ShellCommands = ReturnType<typeof useShellCommands>;

export function useShellCommands() {
  const navigate = useNavigate();
  const router = useRouter();
  const { toggleSidebar } = useSidebar();

  const open = ({ path }: { path: string }) => void navigate({ href: path });

  /** Closing the visible tab navigates first and drops the tab only once the
      route really changed, so a blocked navigation never loses the tab. */
  async function change({ transform }: { transform: (state: TabsState) => TabsState }) {
    const before = getTabsState();
    const after = transform(before);
    const current = activeTab({ state: before });
    if (!current || after.tabs.some((tab) => tab.id === current.id)) {
      updateTabs({ change: () => after });
      return;
    }
    const target = activeTab({ state: after })?.path ?? "/";
    const ids = new Set(
      before.tabs
        .filter((tab) => !after.tabs.some((kept) => kept.id === tab.id))
        .filter((tab) => tabKey({ path: tab.path }) !== tabKey({ path: target }))
        .map((tab) => tab.id),
    );
    await navigate({ href: target });
    const now = tabKey({ path: router.state.location.pathname });
    if (now === tabKey({ path: current.path })) return;
    updateTabs({ change: (state) => closeTabs({ state, ids }) });
  }

  function withActive({ action }: { action: (tab: ShellTab) => void }) {
    return () => {
      const tab = activeTab({ state: getTabsState() });
      if (tab) action(tab);
    };
  }

  function cycle({ offset }: { offset: number }) {
    const tab = cycleTab({ state: getTabsState(), offset });
    if (tab) open({ path: tab.path });
  }

  type TabArg = { tab: ShellTab };
  const closeWith = ({ transform }: { transform: (state: TabsState) => TabsState }) =>
    void change({ transform });

  return {
    open,
    activate: ({ tab }: TabArg) => open({ path: tab.path }),
    close: ({ tab }: TabArg) =>
      closeWith({ transform: (state) => closeTab({ state, id: tab.id }) }),
    closeOthers: ({ tab }: TabArg) =>
      closeWith({ transform: (state) => closeOtherTabs({ state, id: tab.id }) }),
    closeToRight: ({ tab }: TabArg) =>
      closeWith({ transform: (state) => closeTabsToRight({ state, id: tab.id }) }),
    closeAll: () => closeWith({ transform: (state) => closeAllTabs({ state }) }),
    togglePin: ({ tab }: TabArg) =>
      updateTabs({ change: (state) => togglePin({ state, id: tab.id }) }),
    move: ({ tab, toIndex }: TabArg & { toIndex: number }) =>
      updateTabs({ change: (state) => moveTab({ state, id: tab.id, toIndex }) }),
    closeActive: withActive({
      action: (tab) => closeWith({ transform: (state) => closeTab({ state, id: tab.id }) }),
    }),
    closeOthersOfActive: withActive({
      action: (tab) => closeWith({ transform: (state) => closeOtherTabs({ state, id: tab.id }) }),
    }),
    togglePinActive: withActive({
      action: (tab) => updateTabs({ change: (state) => togglePin({ state, id: tab.id }) }),
    }),
    reopenClosed: () => {
      const { state, path } = popClosed({ state: getTabsState() });
      updateTabs({ change: () => state });
      if (path) open({ path });
    },
    nextTab: () => cycle({ offset: 1 }),
    previousTab: () => cycle({ offset: -1 }),
    back: () => router.history.back(),
    forward: () => router.history.forward(),
    toggleSidebar,
    reload: () => window.location.reload(),
    canQuit: desktopDbPersists(),
    quit: () => void Application.Quit(),
  };
}
