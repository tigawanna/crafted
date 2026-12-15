/* The Ctrl+K palette: one box for the whole app. Typing searches the library
   (keyword hits at once, meaning-ranked hits a beat later); a leading ">"
   switches to commands, as in VS Code (Ctrl+Shift+P opens it that way). The
   input stays at the top while results scroll beneath it. */
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { closePalette, usePaletteState } from "@/modules/global-search/palette-store";
import { useHybridSearch } from "@/modules/global-search/use-hybrid-search";
import { useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import type { ShellCommands } from "../hooks/use-shell-commands";
import { PaletteFooter } from "./PaletteFooter";
import { PaletteList, type PaletteItem } from "./PaletteList";
import { RefiningSpinner } from "./RefiningSpinner";
import { matchCommands, usePaletteCommands } from "./use-palette-commands";

type PaletteProps = { commands: ShellCommands; onShowShortcuts: () => void };

export function CommandPalette(props: PaletteProps) {
  const { open, query } = usePaletteState();
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : closePalette())}>
      <DialogContent
        showCloseButton={false}
        className="top-[12%] flex max-h-[70vh] translate-y-0 flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
        data-test="command-palette"
      >
        <DialogTitle className="sr-only">Search and commands</DialogTitle>
        <DialogDescription className="sr-only">
          Search the library by words and meaning, or type a greater-than sign for commands.
        </DialogDescription>
        {/* Mounted only while open, so each opening starts from its own query. */}
        {open ? <PaletteBody {...props} initialQuery={query} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function PaletteBody({
  commands,
  onShowShortcuts,
  initialQuery,
}: PaletteProps & { initialQuery: string }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState(initialQuery);
  const [activeIndex, setActiveIndex] = useState(0);
  const commandMode = query.startsWith(">");
  const allCommands = usePaletteCommands({ commands, onShowShortcuts });
  const search = useHybridSearch({ query: commandMode ? "" : query });

  let items: PaletteItem[];
  if (commandMode) {
    items = matchCommands({ commands: allCommands, query: query.slice(1) }).map((command) => ({
      id: command.id,
      title: command.label,
      meta: command.group,
      shortcut: command.shortcut,
      run: command.run,
    }));
  } else {
    items = search.hits.flatMap((hit) => {
      const href = hit.href;
      if (!href) return [];
      return [
        {
          id: hit.id,
          title: hit.title,
          subtitle: hit.subtitle,
          meta: hit.group,
          run: () => void navigate({ href }),
        },
      ];
    });
  }
  const active = Math.min(activeIndex, Math.max(0, items.length - 1));

  function choose({ item }: { item: PaletteItem }) {
    closePalette();
    item.run();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex(Math.max(0, Math.min(active + step, items.length - 1)));
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const item = items[active];
      if (item) choose({ item });
    }
  }

  return (
    <>
      <div className="flex shrink-0 items-center gap-2 border-b border-base-content/10 px-3">
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <input
          autoFocus
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={onKeyDown}
          placeholder={
            search.semanticReady
              ? "Search by words or meaning, or type > for commands"
              : "Search your library, or type > for commands"
          }
          aria-label="Search or command"
          className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          data-test="command-palette-input"
        />
        {commandMode ? null : <RefiningSpinner active={search.refining} />}
      </div>
      <PaletteList
        items={items}
        activeIndex={active}
        onHover={({ index }) => setActiveIndex(index)}
        onChoose={choose}
        empty={emptyText({ query, commandMode, refining: search.refining })}
      />
      <PaletteFooter commandMode={commandMode} semanticReady={search.semanticReady} />
    </>
  );
}

function emptyText({
  query,
  commandMode,
  refining,
}: {
  query: string;
  commandMode: boolean;
  refining: boolean;
}) {
  if (commandMode) return "No command matches.";
  if (query.trim() === "") return "Type to search résumés, jobs, letters, answers and the rest.";
  if (refining) return "No word matches yet. Looking for matches by meaning…";
  return "Nothing matches. Try other words.";
}
