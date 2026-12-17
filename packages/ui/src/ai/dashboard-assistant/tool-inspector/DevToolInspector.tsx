import type { PageToolPack } from "@repo/isomorphic/agentic/page-assistant-packs";
import type { DashboardToolContext } from "@repo/ai-chat/tools/tool-context";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../../ui/dialog";
import { Wrench } from "lucide-react";
import { lazy, Suspense } from "react";

/** Loaded on demand, so production bundles never include the inspector body. */
const ToolInspector = lazy(() =>
  import("./ToolInspector").then((module) => ({ default: module.ToolInspector })),
);

/** The tool inspector modal in dev builds; nothing in production. */
export function DevToolInspector({
  open,
  onOpenChange,
  pack,
  pageLabel,
  context,
  onAttach,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pack: PageToolPack;
  pageLabel: string;
  context: DashboardToolContext;
  onAttach: (input: { name: string }) => void;
}) {
  if (!import.meta.env.DEV) return null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex h-[min(52rem,calc(100dvh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(76rem,calc(100%-2rem))]"
        data-test="tool-inspector-dialog"
      >
        <DialogHeader className="shrink-0 border-b border-border/60 px-4 py-3 text-left">
          <DialogTitle className="flex items-center gap-2 text-sm">
            <Wrench className="size-4 text-primary" aria-hidden />
            Tool inspector
            <span className="font-normal text-muted-foreground">· dev · {pack}</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Tools the assistant gets on {pageLabel}. Run one by hand, or attach it and ask for it in
            the chat.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <Suspense fallback={<p className="p-4 text-xs text-muted-foreground">Loading…</p>}>
            <ToolInspector pack={pack} context={context} onAttach={onAttach} />
          </Suspense>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
