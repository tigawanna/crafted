/* The palette's result rows: one dense line each (title, a muted subtitle,
   and on the right where it lives or its shortcut), the active one highlighted
   and kept in view while the arrows move it. */
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";
import { useEffect, useRef } from "react";

export type PaletteItem = {
  id: string;
  title: string;
  subtitle?: string;
  /** Right-hand context: a collection ("Jobs") or a command group. */
  meta?: string;
  shortcut?: string;
  run: () => void;
};

export function PaletteList({
  items,
  activeIndex,
  onHover,
  onChoose,
  empty,
}: {
  items: PaletteItem[];
  activeIndex: number;
  onHover: (args: { index: number }) => void;
  onChoose: (args: { item: PaletteItem }) => void;
  empty: string;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${String(activeIndex)}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  if (items.length === 0) {
    return <p className="px-4 py-6 text-sm text-muted-foreground">{empty}</p>;
  }
  return (
    <ul
      ref={listRef}
      role="listbox"
      className="min-h-0 flex-1 overflow-y-auto py-1"
      data-test="command-palette-results"
    >
      {items.map((item, index) => (
        <li
          key={item.id}
          role="option"
          aria-selected={index === activeIndex}
          data-index={index}
          className={cn(
            "mx-1 flex cursor-default items-center gap-3 rounded-md px-3 py-1.5 text-sm",
            index === activeIndex && "bg-base-content/10",
          )}
          onMouseMove={() => onHover({ index })}
          onClick={() => onChoose({ item })}
        >
          <span className="min-w-0 flex-1 truncate">
            {item.title}
            {item.subtitle ? (
              <span className="ml-2 text-xs text-muted-foreground">{item.subtitle}</span>
            ) : null}
          </span>
          {item.meta ? (
            <span className="shrink-0 text-xs text-muted-foreground">{item.meta}</span>
          ) : null}
          {item.shortcut ? <Kbd className="shrink-0">{item.shortcut}</Kbd> : null}
        </li>
      ))}
    </ul>
  );
}
