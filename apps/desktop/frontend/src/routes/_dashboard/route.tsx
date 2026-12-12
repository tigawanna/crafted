import { DashboardAssistant } from "@/components/ai/dashboard-assistant/DashboardAssistant";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { DesktopDbProvider } from "@/data-access-layer/app-db/DesktopDbProvider";
import { TSRBreadCrumbs } from "@repo/libs/tanstack/router/TSRBreadCrumbs";
import { cn } from "@/lib/utils";
import { createFileRoute, Outlet, useLocation } from "@tanstack/react-router";
import { DesktopSidebar } from "./-components/sidebar/DesktopSidebar";
import { readSidebarOpen } from "./-components/sidebar/sidebar-state";

export const Route = createFileRoute("/_dashboard")({
  component: DashboardShell,
});

/** Desktop is dashboard-only: every route sits under the opened AppDb. */
function DashboardShell() {
  return (
    <DesktopDbProvider>
      <TooltipProvider>
        <SidebarProvider defaultOpen={readSidebarOpen()} className="h-svh overflow-hidden">
          <DesktopSidebar />
          <SidebarInset className="min-h-0">
            <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center gap-2 bg-base-100 px-4">
              <SidebarTrigger className="-ml-1" data-test="desktop-sidebar-trigger" />
              <Separator orientation="vertical" className="mr-2 h-4" />
              <TSRBreadCrumbs />
            </header>
            <DashboardMain />
          </SidebarInset>
        </SidebarProvider>
        <DashboardAssistant />
      </TooltipProvider>
    </DesktopDbProvider>
  );
}

/** The résumé AI tab fills the page edge to edge (chat and preview scroll on their own). */
function DashboardMain() {
  const fullBleed = useLocation({
    select: (location) => {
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
      <Outlet />
    </main>
  );
}
