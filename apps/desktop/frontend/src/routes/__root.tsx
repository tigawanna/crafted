import type { QueryClient } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/sonner";
import { ThemeBridge } from "@/lib/appearance/ThemeBridge";
import { ThemeProvider } from "@repo/libs/tanstack/router/theme-provider";
import { Outlet, createRootRouteWithContext } from "@tanstack/react-router";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: RootComponent,
});

function RootComponent() {
  return (
    <ThemeProvider defaultTheme="system" storageKey="cravfted-desktop-theme">
      <ThemeBridge />
      <div className="min-h-screen w-full p-0 m-0">
        <Outlet />
        <Toaster />
      </div>
    </ThemeProvider>
  );
}
