/* One top-level menu (File, Edit, …) in the shared shadcn menubar style. */
import {
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarShortcut,
  MenubarTrigger,
} from "@/components/ui/menubar";
import type { ReactNode } from "react";

export function AppMenu({
  label,
  children,
  badge = false,
}: {
  label: string;
  children: ReactNode;
  /** A small dot on the trigger, e.g. unread release notes. */
  badge?: boolean;
}) {
  return (
    <MenubarMenu>
      <MenubarTrigger
        className="relative h-6 px-2 py-0 text-xs font-normal"
        data-test={`desktop-menu-${label.toLowerCase()}`}
      >
        {label}
        {badge ? (
          <span
            className="absolute top-1 right-0.5 size-1.5 rounded-full bg-primary"
            aria-label="New"
          />
        ) : null}
      </MenubarTrigger>
      <MenubarContent
        className="min-w-56"
        sideOffset={4}
        // Keep focus where the user was working, so Edit commands reach it.
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {children}
      </MenubarContent>
    </MenubarMenu>
  );
}

export function AppMenuItem({
  children,
  shortcut,
  onSelect,
  disabled,
}: {
  children: ReactNode;
  shortcut?: string;
  onSelect: () => void;
  disabled?: boolean;
}) {
  return (
    <MenubarItem className="py-1 text-xs" disabled={disabled} onSelect={onSelect}>
      {children}
      {shortcut ? <MenubarShortcut>{shortcut}</MenubarShortcut> : null}
    </MenubarItem>
  );
}
