/* The title bar's search field, like an editor's command center: it opens
   the palette and shows the shortcut that does the same. */
import { openPalette } from "@/modules/global-search/palette-store";
import { useAppHotkeyList, useFormatForDisplay } from "@tanstack/react-hotkeys";
import { Search } from "lucide-react";

export function PaletteTrigger() {
  const format = useFormatForDisplay();
  const hotkey = useAppHotkeyList().find((item) => item.appHotkey.id === "palette.search")
    ?.appHotkey.hotkey;
  const shortcut = hotkey ? format(hotkey) : "";
  return (
    <button
      type="button"
      onClick={() => openPalette()}
      className="flex h-6 w-full max-w-md items-center gap-2 rounded-md border border-base-content/10 bg-base-100/60 px-2 text-xs text-base-content/50 transition-colors hover:border-base-content/20 hover:text-base-content/80 [--wails-draggable:no-drag]"
      aria-label="Search the library"
      data-test="command-palette-trigger"
    >
      <Search className="size-3.5 shrink-0" aria-hidden />
      <span className="flex-1 truncate text-left">Search</span>
      <kbd className="font-sans text-[10px]">{shortcut}</kbd>
    </button>
  );
}
