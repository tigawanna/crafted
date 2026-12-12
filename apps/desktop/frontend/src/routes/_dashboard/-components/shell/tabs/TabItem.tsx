/* One tab: click to show, middle-click or × to close, drag to reorder,
   right-click for close / pin options. Pinned tabs show a pin (click unpins). */
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { cn } from "@/lib/utils";
import type { ShellTab } from "@/modules/desktop-shell/tabs-state";
import { Pin, X } from "lucide-react";
import type { ShellCommands } from "../hooks/use-shell-commands";
import { describeTab } from "./tab-labels";
import { TabTitle } from "./TabTitle";

type TabItemProps = {
  tab: ShellTab;
  active: boolean;
  last: boolean;
  dragging: boolean;
  commands: ShellCommands;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDrop: () => void;
};

export function TabItem({ tab, active, last, dragging, commands, ...drag }: TabItemProps) {
  const description = describeTab({ path: tab.path });
  const Icon = description.icon;
  const actionClass =
    "grid size-5 shrink-0 place-items-center rounded hover:bg-base-content/10 hover:text-base-content";

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          role="tab"
          aria-selected={active}
          tabIndex={active ? 0 : -1}
          title={tab.path}
          draggable
          data-test="desktop-tab"
          data-active={active}
          className={cn(
            "group relative flex h-full max-w-60 shrink-0 cursor-default items-center gap-2 border-r border-base-content/10 pr-1.5 pl-3 text-xs select-none [--wails-draggable:no-drag]",
            active
              ? "bg-base-100 text-base-content before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:bg-primary"
              : "text-base-content/60 hover:bg-base-content/5 hover:text-base-content/80",
            dragging && "opacity-40",
          )}
          onClick={() => commands.activate({ tab })}
          onMouseDown={(event) => {
            if (event.button === 1) event.preventDefault();
          }}
          onAuxClick={(event) => {
            if (event.button !== 1) return;
            event.preventDefault();
            commands.close({ tab });
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              commands.activate({ tab });
            } else if (event.key === "Delete") {
              event.preventDefault();
              commands.close({ tab });
            }
          }}
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/x-cravfted-tab", tab.id);
            drag.onDragStart();
          }}
          onDragEnd={drag.onDragEnd}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            drag.onDrop();
          }}
        >
          <Icon className={cn("size-3.5 shrink-0", active && "text-primary")} aria-hidden />
          <TabTitle description={description} />
          {tab.pinned ? (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Unpin tab"
              title="Unpin"
              className={cn(actionClass, "text-base-content/50")}
              onClick={(event) => {
                event.stopPropagation();
                commands.togglePin({ tab });
              }}
            >
              <Pin className="size-3" aria-hidden />
            </button>
          ) : (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Close tab"
              title="Close (Ctrl+W)"
              data-test="desktop-tab-close"
              className={cn(actionClass, active ? "visible" : "invisible group-hover:visible")}
              onClick={(event) => {
                event.stopPropagation();
                commands.close({ tab });
              }}
            >
              <X className="size-3.5" aria-hidden />
            </button>
          )}
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="min-w-52">
        <ContextMenuItem onSelect={() => commands.close({ tab })}>
          Close <ContextMenuShortcut>Ctrl+W</ContextMenuShortcut>
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => commands.closeOthers({ tab })}>
          Close others
        </ContextMenuItem>
        <ContextMenuItem disabled={last} onSelect={() => commands.closeToRight({ tab })}>
          Close to the right
        </ContextMenuItem>
        <ContextMenuItem onSelect={commands.closeAll}>Close all unpinned</ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={() => commands.togglePin({ tab })}>
          {tab.pinned ? "Unpin" : "Pin"}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
