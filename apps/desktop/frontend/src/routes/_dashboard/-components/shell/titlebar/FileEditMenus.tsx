/* File and Edit menus. */
import { MenubarSeparator } from "@/components/ui/menubar";
import { isMac, runEditCommand, type EditCommand } from "@/modules/desktop-shell/edit-commands";
import { activeTab } from "@/modules/desktop-shell/tabs-state";
import { useTabs } from "@/modules/desktop-shell/tabs-store";
import type { ShellCommands } from "../hooks/use-shell-commands";
import { AppMenu, AppMenuItem } from "./AppMenu";

export const MOD = isMac ? "⌘" : "Ctrl+";

export function FileMenu({ commands }: { commands: ShellCommands }) {
  const state = useTabs();
  const hasTabs = state.tabs.length > 0;
  const pinned = Boolean(activeTab({ state })?.pinned);
  return (
    <AppMenu label="File">
      <AppMenuItem disabled={!hasTabs} onSelect={commands.closeActive} shortcut={`${MOD}W`}>
        Close tab
      </AppMenuItem>
      <AppMenuItem disabled={!hasTabs} onSelect={commands.closeOthersOfActive}>
        Close other tabs
      </AppMenuItem>
      <AppMenuItem disabled={!hasTabs} onSelect={commands.closeAll}>
        Close all unpinned tabs
      </AppMenuItem>
      <AppMenuItem onSelect={commands.reopenClosed} shortcut={`${MOD}Shift+T`}>
        Reopen closed tab
      </AppMenuItem>
      <AppMenuItem disabled={!hasTabs} onSelect={commands.togglePinActive}>
        {pinned ? "Unpin tab" : "Pin tab"}
      </AppMenuItem>
      <MenubarSeparator />
      <AppMenuItem onSelect={() => commands.open({ path: "/settings" })} shortcut={`${MOD},`}>
        Settings
      </AppMenuItem>
      {commands.canQuit ? (
        <>
          <MenubarSeparator />
          <AppMenuItem onSelect={commands.quit} shortcut={`${MOD}Q`}>
            Quit
          </AppMenuItem>
        </>
      ) : null}
    </AppMenu>
  );
}

const EDIT_ITEMS: Array<{ command: EditCommand; label: string; keys: string } | "separator"> = [
  { command: "undo", label: "Undo", keys: "Z" },
  { command: "redo", label: "Redo", keys: "Shift+Z" },
  "separator",
  { command: "cut", label: "Cut", keys: "X" },
  { command: "copy", label: "Copy", keys: "C" },
  { command: "paste", label: "Paste", keys: "V" },
  "separator",
  { command: "selectAll", label: "Select all", keys: "A" },
];

export function EditMenu() {
  return (
    <AppMenu label="Edit">
      {EDIT_ITEMS.map((item, index) =>
        item === "separator" ? (
          <MenubarSeparator key={`separator-${index}`} />
        ) : (
          <AppMenuItem
            key={item.command}
            onSelect={() => runEditCommand({ command: item.command })}
            shortcut={`${MOD}${item.keys}`}
          >
            {item.label}
          </AppMenuItem>
        ),
      )}
    </AppMenu>
  );
}
