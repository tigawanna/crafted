import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../../ui/dialog";
import { Wrench } from "lucide-react";
import { lazy, Suspense, useEffect } from "react";
import {
  setToolInspectorOpen,
  toggleToolInspector,
  useToolInspectorOpen,
} from "./inspector-open-store";
import { useInspectorSource } from "./use-inspector-store";

/** Loaded on demand, so production bundles never include the inspector body. */
const ToolInspector = lazy(() =>
  import("./ToolInspector").then((module) => ({ default: module.ToolInspector })),
);

/** Alt+P (Option+P on a Mac). `code` is the physical key, so Option+P is not read as "π". */
function isInspectorShortcut(event: KeyboardEvent) {
  return (
    event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.code === "KeyP"
  );
}

function ToolInspectorHost() {
  const open = useToolInspectorOpen();
  const source = useInspectorSource();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!isInspectorShortcut(event)) return;
      event.preventDefault();
      toggleToolInspector();
    }
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, []);

  return (
    <Dialog open={open} onOpenChange={(next) => setToolInspectorOpen({ open: next })}>
      <DialogContent
        className="flex h-[min(52rem,calc(100dvh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(76rem,calc(100%-2rem))]"
        data-test="tool-inspector-dialog"
      >
        <DialogHeader className="shrink-0 border-b border-border/60 px-4 py-3 text-left">
          <DialogTitle className="flex items-center gap-2 text-sm">
            <Wrench className="size-4 text-primary" aria-hidden />
            Tool inspector
            <span className="font-normal text-muted-foreground">
              · dev · {source?.label ?? "no chat"}
            </span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Tools the assistant gets here. Run one by hand, or ask for it in the chat. Alt+P opens
            and closes this anywhere.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <Suspense fallback={<p className="p-4 text-xs text-muted-foreground">Loading…</p>}>
            <ToolInspector
              onAsk={({ source: target, name }) => {
                setToolInspectorOpen({ open: false });
                target.onAsk({ name });
              }}
            />
          </Suspense>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function NoInspector() {
  return null;
}

/**
 * Mount once per app layout. Dev builds get the inspector modal and its
 * Alt+P shortcut; production gets nothing.
 */
export const DevToolInspectorHost = import.meta.env.DEV ? ToolInspectorHost : NoInspector;
