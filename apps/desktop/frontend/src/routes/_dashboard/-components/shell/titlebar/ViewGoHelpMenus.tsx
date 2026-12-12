/* View, Go and Help menus. */
import {
  MenubarRadioGroup,
  MenubarRadioItem,
  MenubarSeparator,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
} from "@/components/ui/menubar";
import { THEME_LABELS, type ThemeMode } from "@/lib/appearance/constants";
import { setThemeMode, useAppearance } from "@/lib/appearance/store";
import { isMac } from "@/modules/desktop-shell/edit-commands";
import { useTabs } from "@/modules/desktop-shell/tabs-store";
import { useChangelogUnseen } from "@/modules/changelog/seen";
import { openExternal } from "@/modules/desktop-shell/open-external";
import { desktopPrimaryRoutes } from "../../sidebar/desktop-sidebar-routes";
import type { ShellCommands } from "../hooks/use-shell-commands";
import { AppMenu, AppMenuItem } from "./AppMenu";
import { MOD } from "./FileEditMenus";

// "Custom" needs a saved theme, so it is picked in Settings, not here.
const MENU_THEMES: Array<{ mode: ThemeMode; label: string }> = [
  { mode: "light", label: THEME_LABELS.light },
  { mode: "dark", label: THEME_LABELS.dark },
  { mode: "black", label: THEME_LABELS.black },
  { mode: "system", label: "Match system" },
];

/** Goes through the appearance store: ThemeBridge reverts direct provider changes. */
function ThemeSubmenu() {
  const { mode } = useAppearance();
  return (
    <MenubarSub>
      <MenubarSubTrigger className="py-1 text-xs">Theme</MenubarSubTrigger>
      <MenubarSubContent className="min-w-44">
        <MenubarRadioGroup value={mode}>
          {MENU_THEMES.map((item) => (
            <MenubarRadioItem
              key={item.mode}
              value={item.mode}
              className="py-1 text-xs"
              onSelect={() => setThemeMode({ mode: item.mode })}
            >
              {item.label}
            </MenubarRadioItem>
          ))}
        </MenubarRadioGroup>
      </MenubarSubContent>
    </MenubarSub>
  );
}

export function ViewMenu({ commands }: { commands: ShellCommands }) {
  return (
    <AppMenu label="View">
      <AppMenuItem onSelect={commands.toggleSidebar} shortcut={`${MOD}B`}>
        Toggle sidebar
      </AppMenuItem>
      <ThemeSubmenu />
      <MenubarSeparator />
      <AppMenuItem onSelect={commands.reload} shortcut={`${MOD}R`}>
        Reload window
      </AppMenuItem>
    </AppMenu>
  );
}

export function GoMenu({ commands }: { commands: ShellCommands }) {
  const hasTabs = useTabs().tabs.length > 0;
  return (
    <AppMenu label="Go">
      {desktopPrimaryRoutes.map((route) =>
        route.sublinks ? (
          <MenubarSub key={route.title}>
            <MenubarSubTrigger className="py-1 text-xs">{route.title}</MenubarSubTrigger>
            <MenubarSubContent className="min-w-48">
              {route.sublinks.map((link) => (
                <AppMenuItem key={link.href} onSelect={() => commands.open({ path: link.href })}>
                  {link.title}
                </AppMenuItem>
              ))}
            </MenubarSubContent>
          </MenubarSub>
        ) : (
          <AppMenuItem key={route.href} onSelect={() => commands.open({ path: route.href })}>
            {route.title}
          </AppMenuItem>
        ),
      )}
      <MenubarSeparator />
      <AppMenuItem disabled={!hasTabs} onSelect={commands.nextTab} shortcut={`${MOD}Tab`}>
        Next tab
      </AppMenuItem>
      <AppMenuItem disabled={!hasTabs} onSelect={commands.previousTab} shortcut={`${MOD}Shift+Tab`}>
        Previous tab
      </AppMenuItem>
      <MenubarSeparator />
      <AppMenuItem onSelect={commands.back} shortcut={isMac ? "⌘[" : "Alt+←"}>
        Back
      </AppMenuItem>
      <AppMenuItem onSelect={commands.forward} shortcut={isMac ? "⌘]" : "Alt+→"}>
        Forward
      </AppMenuItem>
    </AppMenu>
  );
}

export function HelpMenu({
  commands,
  onShowShortcuts,
}: {
  commands: ShellCommands;
  onShowShortcuts: () => void;
}) {
  const unseen = useChangelogUnseen();
  return (
    <AppMenu label="Help" badge={unseen}>
      <AppMenuItem onSelect={() => commands.open({ path: "/help" })} shortcut="F1">
        Guides and FAQ
      </AppMenuItem>
      <AppMenuItem onSelect={onShowShortcuts} shortcut="?">
        Keyboard shortcuts
      </AppMenuItem>
      <MenubarSeparator />
      <AppMenuItem onSelect={() => commands.open({ path: "/whats-new" })}>
        What&apos;s new{unseen ? " •" : ""}
      </AppMenuItem>
      <AppMenuItem onSelect={() => commands.open({ path: "/feedback" })}>Send feedback</AppMenuItem>
      <AppMenuItem onSelect={() => openExternal({ url: __SITE_URL__ })}>
        Open Cravfted website
      </AppMenuItem>
    </AppMenu>
  );
}
