/* Wires the declared app hotkeys (modules/desktop-shell/app-hotkeys.ts) to the
   shell's actions. Ctrl+B stays with the shared SidebarProvider, which already
   listens for it; registering it here too would toggle the sidebar twice. */
import { GO_TARGETS } from "@/modules/desktop-shell/app-hotkeys";
import { openPalette } from "@/modules/global-search/palette-store";
import { useAppHotkeys, useHotkeys, type UseHotkeyDefinition } from "@tanstack/react-hotkeys";
import type { ShellCommands } from "./use-shell-commands";

export function useShellShortcuts({
  commands,
  onShowShortcuts,
}: {
  commands: ShellCommands;
  onShowShortcuts: () => void;
}) {
  const hotkeys = useAppHotkeys();
  const goTo = GO_TARGETS.map((target): UseHotkeyDefinition => ({
    hotkey: hotkeys[target.id],
    callback: () => commands.open({ path: target.path }),
  }));

  useHotkeys([
    { hotkey: hotkeys["palette.search"], callback: () => openPalette() },
    { hotkey: hotkeys["palette.commands"], callback: () => openPalette({ query: ">" }) },
    { hotkey: hotkeys["tabs.close"], callback: commands.closeActive },
    { hotkey: hotkeys["tabs.reopen"], callback: commands.reopenClosed },
    { hotkey: hotkeys["tabs.next"], callback: commands.nextTab },
    { hotkey: hotkeys["tabs.previous"], callback: commands.previousTab },
    { hotkey: hotkeys["nav.back"], callback: commands.back },
    { hotkey: hotkeys["nav.forward"], callback: commands.forward },
    { hotkey: hotkeys["app.settings"], callback: () => commands.open({ path: "/settings" }) },
    { hotkey: hotkeys["app.reload"], callback: commands.reload },
    {
      hotkey: hotkeys["app.quit"],
      callback: commands.quit,
      options: { enabled: commands.canQuit },
    },
    { hotkey: hotkeys["help.shortcuts"], callback: onShowShortcuts },
    { hotkey: hotkeys["help.open"], callback: () => commands.open({ path: "/help" }) },
    ...goTo,
  ]);
}
