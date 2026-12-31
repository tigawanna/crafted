import { installAppSettingsProvider } from "@/modules/app-settings/settings-provider";
import { DashboardAssistant } from "@/components/ai/dashboard-assistant/DashboardAssistant";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { DesktopDbProvider } from "@/data-access-layer/app-db/DesktopDbProvider";
import { cn } from "@/lib/utils";
import { appHotkeys } from "@/modules/desktop-shell/app-hotkeys";
import { tabKey } from "@/modules/desktop-shell/tabs-state";
import { useTabs } from "@/modules/desktop-shell/tabs-store";
import { trackEditFocus } from "@/modules/desktop-shell/edit-commands";
import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { createFileRoute, Outlet, useLocation } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useShellCommands } from "./-components/shell/hooks/use-shell-commands";
import { useShellShortcuts } from "./-components/shell/hooks/use-shell-shortcuts";
import { useTabSync } from "./-components/shell/hooks/use-tab-sync";
import { KeepAliveTabs } from "./-components/shell/keep-alive/KeepAliveTabs";
import { CommandPalette } from "./-components/shell/palette/CommandPalette";
import { StatusBar } from "./-components/shell/StatusBar";
import { useAgentLive } from "@/modules/agents/follow/use-agent-live";
import { useEmbeddingsLive } from "@/modules/embeddings/use-embeddings-live";
import { useTelemetryLive } from "@/modules/telemetry/use-telemetry-live";
import { TabStrip } from "./-components/shell/tabs/TabStrip";
import { ShortcutsDialog } from "./-components/shell/titlebar/ShortcutsDialog";
import { TitleBar } from "./-components/shell/titlebar/TitleBar";
import { DesktopSidebar } from "./-components/sidebar/DesktopSidebar";
import { readSidebarOpen } from "./-components/sidebar/sidebar-state";

export const Route = createFileRoute("/_dashboard")({
  component: DashboardShell,
});

/** Desktop is dashboard-only: every route sits under the opened AppDb.
    Editor-style chrome: menu bar on top, tabs over the page, status bar below. */
function DashboardShell() {
  return (
    <DesktopDbProvider>
      <TooltipProvider>
        {/* Radix/shadcn controls call preventDefault on keys they handle;
            the library's guidance is to let hotkeys see those events anyway. */}
        <HotkeysProvider
          appHotkeys={appHotkeys}
          defaultOptions={{ hotkey: { ignoreDefaultPrevented: true } }}
        >
          <SidebarProvider
            defaultOpen={readSidebarOpen()}
            className="h-svh min-h-0 flex-col overflow-hidden"
          >
            <DesktopChrome />
          </SidebarProvider>
        </HotkeysProvider>
        <DashboardAssistant />
      </TooltipProvider>
    </DesktopDbProvider>
  );
}

/** Lives inside SidebarProvider, since the menus toggle the sidebar. */
function DesktopChrome() {
  const commands = useShellCommands();
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  useTabSync();
  // Go's embeddings events feed the status bar, settings and search from here.
  useEmbeddingsLive();
  // CPU/RAM samples for the status bar and Settings → Performance.
  useTelemetryLive();
  // Outside agents: the status bar item, Follow agent and the preview highlight.
  useAgentLive();
  // The assistant's Settings tools read sync, embeddings, telemetry and themes through this.
  useEffect(() => installAppSettingsProvider(), []);
  useShellShortcuts({ commands, onShowShortcuts: () => setShortcutsOpen(true) });
  useEffect(() => trackEditFocus({ ignoreSelector: ".desktop-titlebar, [role=menu]" }), []);

  return (
    <>
      <TitleBar commands={commands} onShowShortcuts={() => setShortcutsOpen(true)} />
      <div className="flex min-h-0 flex-1">
        <DesktopSidebar />
        <SidebarInset className="min-h-0 min-w-0">
          <TabStrip commands={commands} />
          <DashboardMain />
        </SidebarInset>
      </div>
      <StatusBar />
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      <CommandPalette commands={commands} onShowShortcuts={() => setShortcutsOpen(true)} />
    </>
  );
}

/** The résumé AI tab and settings fill the page edge to edge (their panes scroll on their own).
    The 5 most recently used tabs stay mounted in <Activity>, so switching back keeps their state.
    <main> is the one scroll container, so scroll position is shared between tabs. */
function DashboardMain() {
  const { tabs } = useTabs();
  const openKeys = new Set(tabs.map((tab) => tabKey({ path: tab.path })));
  const fullBleed = useLocation({
    select: (location) => {
      if (/^\/settings\/?$/.test(location.pathname)) return true;
      if (!/^\/resumes\/[^/]+\/?$/.test(location.pathname)) return false;
      const search: unknown = location.search;
      return (
        typeof search === "object" && search !== null && "tab" in search && search.tab === "ai"
      );
    },
  });
  return (
    <main
      className={cn(
        "@container/main flex min-h-0 w-full min-w-0 flex-1 flex-col",
        fullBleed ? "overflow-hidden" : "overflow-auto p-6",
      )}
    >
      <KeepAliveTabs openKeys={openKeys}>
        <Outlet />
      </KeepAliveTabs>
    </main>
  );
}
