/* Collapsible desktop sidebar, built from the shared packages/ui sidebar like web's dashboard sidebar.
   The app icon lives in the title bar now, and theme switching in View, so the
   sidebar is just navigation and the account. */
import { SidebarLinks } from "@/components/sidebar/SidebarLinks";
import type { SidebarItem } from "@/components/sidebar/types";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarRail,
} from "@/components/ui/sidebar";
import { desktopAccountRoutes, desktopPrimaryRoutes } from "./desktop-sidebar-routes";
import { DesktopSidebarUser } from "./DesktopSidebarUser";

export function DesktopSidebar() {
  return (
    <Sidebar
      collapsible="icon"
      data-test="desktop-sidebar"
      // The shared sidebar is fixed to the full window height; fit it between
      // the title bar (h-8) and the status bar (h-6).
      className="top-8 bottom-6 h-auto"
    >
      <SidebarContent className="bg-primary/10 pt-1">
        <SidebarSection label="Menu" links={desktopPrimaryRoutes} />
        <SidebarSection label="Account" links={desktopAccountRoutes} />
      </SidebarContent>
      <SidebarFooter className="gap-3 bg-primary/15 pb-3">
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
