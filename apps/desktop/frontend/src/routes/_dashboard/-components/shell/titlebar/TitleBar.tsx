/* The slim top bar: a small app icon in the corner, the File / Edit / View /
   Go / Help menus, the search field in the middle, and a sidebar toggle. The
   empty space drags the window. */
import { WhiskersIcon } from "@/components/icon/WhiskersIcon";
import { Menubar } from "@/components/ui/menubar";
import { useSidebar } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { isMac } from "@/modules/desktop-shell/edit-commands";
import { PanelLeft } from "lucide-react";
import type { ShellCommands } from "../hooks/use-shell-commands";
import { PaletteTrigger } from "../palette/PaletteTrigger";
import { EditMenu, FileMenu, MOD } from "./FileEditMenus";
import { GoMenu, HelpMenu, ViewMenu } from "./ViewGoHelpMenus";

export function TitleBar({
  commands,
  onShowShortcuts,
}: {
  commands: ShellCommands;
  onShowShortcuts: () => void;
}) {
  const { open } = useSidebar();

  return (
    <header
      data-test="desktop-titlebar"
      className={cn(
        "desktop-titlebar flex h-8 shrink-0 items-center gap-1 border-b border-base-content/10 bg-base-200 pr-1.5 text-base-content/70 [--wails-draggable:drag]",
        // macOS draws the traffic lights over the top-left corner (hidden-inset title bar).
        isMac ? "pl-20" : "pl-2.5",
      )}
    >
      {/* The app icon's colours (apps/desktop/appicon.svg): bright green on a
          deep green tile, so the thin strokes read on the dark title bar. */}
      <span className="mr-1 grid size-5 shrink-0 place-items-center rounded-[5px] bg-[#0b2a1a]">
        <WhiskersIcon className="size-4 text-[#06d079]" aria-label="Cravfted" />
      </span>
      <Menubar className="h-7 gap-0 border-0 bg-transparent p-0 shadow-none [--wails-draggable:no-drag]">
        <FileMenu commands={commands} />
        <EditMenu />
        <ViewMenu commands={commands} />
        <GoMenu commands={commands} />
        <HelpMenu commands={commands} onShowShortcuts={onShowShortcuts} />
      </Menubar>
      {/* The flex-1 space either side still drags the window. */}
      <div className="flex flex-1 justify-center px-4">
        <PaletteTrigger />
      </div>
      <button
        type="button"
        className="grid h-6 w-7 place-items-center rounded hover:bg-base-content/10 hover:text-base-content [--wails-draggable:no-drag]"
        aria-label="Toggle sidebar"
        aria-pressed={open}
        title={`Toggle sidebar (${MOD}B)`}
        data-test="desktop-sidebar-trigger"
        onClick={commands.toggleSidebar}
      >
        <PanelLeft className="size-4" aria-hidden />
      </button>
    </header>
  );
}
