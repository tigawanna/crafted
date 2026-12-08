/* Sidebar footer account control: signed-in email with sign out, or a sign-in shortcut. */
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { desktopAuth, Status } from "@/services/auth/desktop-auth";
import { useDesktopAuth } from "@/services/auth/use-desktop-auth";
import { unwrapUnknownError } from "@repo/utils/errors";
import { useMutation } from "@tanstack/react-query";
import { ChevronsUpDown, KeyRound, Loader2, LogOut } from "lucide-react";
import { toast } from "sonner";

export function DesktopSidebarUser() {
  const session = useDesktopAuth();
  const { state, isMobile } = useSidebar();
  // Collapsed to icons: render only the icon or avatar, like web's sidebar user.
  const expanded = state === "expanded" || isMobile;
  const signIn = useMutation({
    mutationFn: () => desktopAuth.startSignIn({ useLoopback: false }),
    onError(err: unknown) {
      toast.error("Could not open the browser", { description: unwrapUnknownError(err).message });
    },
  });
  const signOut = useMutation({ mutationFn: () => desktopAuth.signOut() });

  if (session.status === Status.StatusLoading || session.pending) {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton size="lg" disabled tooltip="Checking sign-in">
            <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
            {expanded ? (
              <span className="truncate">
                {session.pending ? "Finish in your browser…" : "Checking sign-in…"}
              </span>
            ) : null}
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }

  if (session.status !== Status.StatusAuthenticated) {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            size="lg"
            tooltip="Sign in to sync"
            data-test="desktop-sidebar-sign-in"
            disabled={signIn.isPending}
            onClick={() => signIn.mutate()}
          >
            <KeyRound className="size-4 shrink-0" aria-hidden />
            {expanded ? <span className="truncate font-medium">Sign in to sync</span> : null}
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }

  const email = session.user?.email ?? "your account";
  const name = session.user?.name || email;

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              tooltip={email}
              data-test="desktop-sidebar-account"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <Avatar className="size-6 shrink-0 rounded-lg">
                <AvatarImage src={session.user?.picture || undefined} alt={name} />
                <AvatarFallback className="rounded-lg text-xs">
                  {name.slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              {expanded ? (
                <>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">{name}</span>
                    <span className="truncate text-xs">{email}</span>
                  </div>
                  <ChevronsUpDown className="ml-auto size-4" aria-hidden />
                </>
              ) : null}
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="min-w-56 rounded-lg" side="right" align="end">
            <DropdownMenuLabel className="grid gap-1 font-normal">
              <span className="truncate text-sm font-medium">{email}</span>
              {session.persistent ? null : (
                <span className="text-warning text-xs text-pretty">
                  No system keychain found: you will be signed out when the app closes.
                </span>
              )}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              data-test="desktop-sign-out"
              disabled={signOut.isPending}
              onClick={() => signOut.mutate()}
            >
              <LogOut /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
