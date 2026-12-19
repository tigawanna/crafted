/* Every command the palette can run (Ctrl+Shift+P, or ">" in Ctrl+K): the
   shell's actions, the "Go to" jumps and a few settings pages, each with its
   shortcut when it has one, so the palette also teaches the keyboard. */
import { GO_TARGETS } from "@/modules/desktop-shell/app-hotkeys";
import { embeddingsClient } from "@/modules/embeddings/embeddings-client";
import { useAppHotkeyList, useFormatForDisplay } from "@tanstack/react-hotkeys";
import type { ShellCommands } from "../hooks/use-shell-commands";

export type PaletteCommand = {
  id: string;
  label: string;
  group: string;
  shortcut?: string;
  run: () => void;
};

export function usePaletteCommands({
  commands,
  onShowShortcuts,
}: {
  commands: ShellCommands;
  onShowShortcuts: () => void;
}): PaletteCommand[] {
  const list = useAppHotkeyList();
  const format = useFormatForDisplay();
  const shortcut = (id: string) => {
    const hotkey = list.find((item) => item.appHotkey.id === id)?.appHotkey.hotkey;
    return hotkey ? format(hotkey) : undefined;
  };
  const name = (id: string) =>
    list.find((item) => item.appHotkey.id === id)?.appHotkey.meta?.name ?? id;
  const open = (path: string) => () => commands.open({ path });

  return [
    ...GO_TARGETS.map((target) => ({
      id: target.id,
      label: `Go to ${name(target.id)}`,
      group: "Go to",
      shortcut: shortcut(target.id),
      run: open(target.path),
    })),
    {
      id: "app.settings",
      label: "Open settings",
      group: "Settings",
      shortcut: shortcut("app.settings"),
      run: open("/settings"),
    },
    {
      id: "settings.embeddings",
      label: "Embeddings: Models",
      group: "Settings",
      run: open("/embeddings?tab=models"),
    },
    {
      id: "settings.activity",
      label: "Embeddings: Indexing activity",
      group: "Settings",
      run: open("/embeddings?tab=activity"),
    },
    {
      id: "settings.embedding-switches",
      label: "Settings: Embeddings",
      group: "Settings",
      run: open("/settings#embeddings"),
    },
    {
      id: "settings.sync",
      label: "Settings: Sync",
      group: "Settings",
      run: open("/settings#sync"),
    },
    {
      id: "embeddings.reindex",
      label: "Re-index the library for search",
      group: "Library",
      run: () => void embeddingsClient.reindex(),
    },
    {
      id: "view.sidebar",
      label: "Toggle sidebar",
      group: "Window",
      shortcut: shortcut("view.sidebar"),
      run: commands.toggleSidebar,
    },
    {
      id: "tabs.reopen",
      label: "Reopen closed tab",
      group: "Window",
      shortcut: shortcut("tabs.reopen"),
      run: commands.reopenClosed,
    },
    {
      id: "tabs.close",
      label: "Close tab",
      group: "Window",
      shortcut: shortcut("tabs.close"),
      run: commands.closeActive,
    },
    {
      id: "app.reload",
      label: "Reload window",
      group: "Window",
      shortcut: shortcut("app.reload"),
      run: commands.reload,
    },
    {
      id: "help.shortcuts",
      label: "Keyboard shortcuts",
      group: "Help",
      shortcut: shortcut("help.shortcuts"),
      run: onShowShortcuts,
    },
  ];
}

/** Commands whose label holds every word of the query, in catalog order. */
export function matchCommands({ commands, query }: { commands: PaletteCommand[]; query: string }) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return commands.filter((command) => {
    const haystack = `${command.label} ${command.group}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}
