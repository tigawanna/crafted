import { TooltipProvider } from "@/components/ui/tooltip";
import { WindowControls } from "./-components/WindowControls";
import { DesktopDbProvider } from "@/data-access-layer/app-db/DesktopDbProvider";
import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { House, Settings } from "lucide-react";

export const Route = createFileRoute("/_dashboard")({
  component: DashboardShell,
});

/** Desktop is dashboard-only: every route sits under the opened AppDb. */
function DashboardShell() {
  return (
    <DesktopDbProvider>
      <TooltipProvider>
        <nav className="flex items-center gap-2 border-b border-border/60 px-6 py-2 text-sm">
          <Link
            to="/"
            className="flex items-center gap-1.5 rounded-md px-2 py-1 hover:bg-base-200"
            activeOptions={{ exact: true }}
            activeProps={{ className: "font-semibold" }}
            data-test="desktop-nav-home"
          >
            <House className="size-4" aria-hidden /> Dashboard
          </Link>
          <Link
            to="/settings"
            className="ml-auto flex items-center gap-1.5 rounded-md px-2 py-1 hover:bg-base-200"
            activeProps={{ className: "font-semibold" }}
            data-test="desktop-nav-settings"
          >
            <Settings className="size-4" aria-hidden /> Settings
          </Link>
          <WindowControls className="ml-2 border-l border-border/60 pl-2" />
        </nav>
        <main className="p-6">
          <Outlet />
        </main>
      </TooltipProvider>
    </DesktopDbProvider>
  );
}
