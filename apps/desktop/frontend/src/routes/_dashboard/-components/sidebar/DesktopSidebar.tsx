/* Collapsible desktop sidebar, built from the shared packages/ui sidebar like web's dashboard sidebar. */
import { DashboardTheme } from "@/components/dashoboard-sidebar/DashboardTheme";
import { WhiskersIcon } from "@/components/icon/WhiskersIcon";
import { SidebarLinks } from "@/components/sidebar/SidebarLinks";
import type { SidebarItem } from "@/components/sidebar/types";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { Link } from "@tanstack/react-router";
import { desktopAccountRoutes, desktopPrimaryRoutes } from "./desktop-sidebar-routes";
import { DesktopSidebarUser } from "./DesktopSidebarUser";

export function DesktopSidebar() {
  const { open } = useSidebar();

  return (
    <Sidebar collapsible="icon" data-test="desktop-sidebar">
      <SidebarHeader className="bg-primary/10">
        <Link
          to="/"
          aria-label="Dashboard"
          className="flex items-center justify-center rounded-sm"
          data-test="desktop-nav-home"
        >
          <WhiskersIcon className={cn("text-primary", open ? "h-20 w-full" : "size-8")} />
        </Link>
      </SidebarHeader>
      <SidebarContent className="bg-primary/10">
        <SidebarSection label="Menu" links={desktopPrimaryRoutes} />
        <SidebarSection label="Account" links={desktopAccountRoutes} />
      </SidebarContent>
      <SidebarFooter className="gap-3 bg-primary/15 pb-3">
        <DashboardTheme />
        <DesktopSidebarUser />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

function SidebarSection({ label, links }: { label: string; links: SidebarItem[] }) {
  return (
    <SidebarGroup>
      <SidebarGroupLabel className="text-sm font-semibold tracking-wide">{label}</SidebarGroupLabel>
      <SidebarLinks links={links} />
    </SidebarGroup>
  );
}
