/* Help → Keyboard shortcuts (or press ?). Built from the app hotkey catalog,
   so every shortcut that exists is listed and nothing that doesn't. */
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import {
  HotkeysProvider,
  useAppHotkeyList,
  useAppHotkeys,
  useFormatForDisplay,
  useHotkey,
} from "@tanstack/react-hotkeys";
import { useId } from "react";

type DialogProps = { open: boolean; onOpenChange: (open: boolean) => void };

function ShortcutList({ onOpenChange }: Pick<DialogProps, "onOpenChange">) {
  const items = useAppHotkeyList();
  const format = useFormatForDisplay();
  // The same key that opened the list closes it.
  useHotkey(useAppHotkeys()["help.shortcuts"], () => onOpenChange(false));

  const groups = new Map<string, typeof items>();
  for (const item of items) {
    const group = item.appHotkey.meta?.group ?? "Other";
    groups.set(group, [...(groups.get(group) ?? []), item]);
  }

  const columns = splitBalanced({ groups: [...groups] });

  return (
    <div className="grid max-h-[70vh] gap-x-12 gap-y-6 overflow-y-auto pr-1 sm:grid-cols-2">
      {columns.map((column, index) => (
        <div key={index} className="flex flex-col gap-6">
          {column.map(([group, rows]) => (
            <section key={group} className="grid content-start gap-1.5">
              <h3 className="text-xs font-semibold tracking-wide text-base-content/50 uppercase">
                {group}
              </h3>
              {rows.map(({ appHotkey }) => (
                <div key={appHotkey.id} className="flex items-center justify-between gap-3 text-sm">
                  <span>{appHotkey.meta?.name ?? appHotkey.id}</span>
                  <Kbd>{appHotkey.hotkey ? format(appHotkey.hotkey) : "—"}</Kbd>
                </div>
              ))}
            </section>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Two columns of about equal height, keeping the catalog's group order:
    cut the list where the row counts (a heading counts as a row) come closest;
    on a tie the later cut wins, so short groups stay with the ones before them. */
function splitBalanced<T>({ groups }: { groups: [string, T[]][] }) {
  const sizes = groups.map(([, rows]) => rows.length + 1);
  const total = sizes.reduce((sum, size) => sum + size, 0);
  let best = 0;
  let bestGap = total;
  let left = 0;
  for (let cut = 0; cut <= groups.length; cut++) {
    const gap = Math.abs(total - 2 * left);
    if (gap <= bestGap) {
      best = cut;
      bestGap = gap;
    }
    left += sizes[cut] ?? 0;
  }
  return [groups.slice(0, best), groups.slice(best)];
}

export function ShortcutsDialog({ open, onOpenChange }: DialogProps) {
  const scope = `shortcuts-${useId()}`;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl" data-test="desktop-shortcuts-dialog">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>
            For “Go to”, press G, then the letter. Ctrl+Z and the usual editing keys work too.
          </DialogDescription>
        </DialogHeader>
        {/* Exclusive scope: other shortcuts pause while the list is open. */}
        <HotkeysProvider scope={scope} exclusive>
          <ShortcutList onOpenChange={onOpenChange} />
        </HotkeysProvider>
      </DialogContent>
    </Dialog>
  );
}
