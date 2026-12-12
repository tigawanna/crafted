/* The row of open tabs above the page, like an editor's. */
import { useTabs } from "@/modules/desktop-shell/tabs-store";
import { useEffect, useRef, useState } from "react";
import type { ShellCommands } from "../hooks/use-shell-commands";
import { TabItem } from "./TabItem";

export function TabStrip({ commands }: { commands: ShellCommands }) {
  const { tabs, activeId } = useTabs();
  const stripRef = useRef<HTMLDivElement>(null);
  const [dragId, setDragId] = useState<string | null>(null);

  // Keep the active tab in view after keyboard switching or reopening.
  useEffect(() => {
    const active = stripRef.current?.querySelector('[aria-selected="true"]');
    active?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeId]);

  function dropAt({ index }: { index: number }) {
    const dragged = tabs.find((tab) => tab.id === dragId);
    if (dragged) commands.move({ tab: dragged, toIndex: index });
    setDragId(null);
  }

  return (
    <div
      ref={stripRef}
      role="tablist"
      aria-label="Open tabs"
      data-test="desktop-tabstrip"
      className="flex h-9 shrink-0 overflow-x-auto overflow-y-hidden border-b border-base-content/10 bg-base-200 [scrollbar-width:none]"
      onWheel={(event) => {
        // A vertical wheel scrolls the strip sideways, as in editors.
        if (stripRef.current) stripRef.current.scrollLeft += event.deltaY;
      }}
    >
      {tabs.map((tab, index) => (
        <TabItem
          key={tab.id}
          tab={tab}
          active={tab.id === activeId}
          last={index === tabs.length - 1}
          dragging={tab.id === dragId}
          commands={commands}
          onDragStart={() => setDragId(tab.id)}
          onDragEnd={() => setDragId(null)}
          onDrop={() => dropAt({ index })}
        />
      ))}
      <div
        className="min-w-6 flex-1"
        onDragOver={(event) => event.preventDefault()}
        onDrop={() => dropAt({ index: tabs.length - 1 })}
      />
    </div>
  );
}
