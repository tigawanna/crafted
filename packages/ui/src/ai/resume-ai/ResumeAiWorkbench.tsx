/* The workbench's AI tab, shared by web and desktop: a full-height chat with the tab row on top. */
import type { WorkbenchTab } from "@repo/isomorphic/agentic/tool-schemas/resume/index";
import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { useResumeWorkbenchActions } from "../../resume/workbench/workbench-context";
import type { WorkbenchPanel } from "../../resume/workbench/ResumeWorkbenchView";
import { EventSourcedResumeAiTab } from "./EventSourcedResumeAiTab";
import type { RenderPreviewPublish } from "./preview/ResumeAiLivePreview";

type AiTabOptions = {
  /** Dev chat lab only. Production leaves this unset. */
  lab?: { connection: string; preset: string };
  /** Publish control in the live preview; hosts without publishing leave it out. */
  renderPublish?: RenderPreviewPublish;
};

/** Tabs a host offers, in order, for the row above the chat. */
export type AiWorkbenchTab = { value: WorkbenchTab; label: string };

/** The "AI" entry for the shared workbench's tab list. */
export function aiWorkbenchPanel({ lab, renderPublish }: AiTabOptions = {}): WorkbenchPanel {
  return {
    value: "ai",
    label: "AI",
    content: <EventSourcedResumeAiTab lab={lab} renderPublish={renderPublish} />,
  };
}

/**
 * The AI tab drops the workbench header and fills the page, so the chat and preview get the room.
 * The host's main area must not pad or scroll on this tab.
 */
export function ResumeAiWorkbenchView({
  tabs,
  lab,
  renderPublish,
  navExtra,
  footer,
}: AiTabOptions & {
  tabs: AiWorkbenchTab[];
  /** Extra controls on the tab row, used by the chat lab. */
  navExtra?: ReactNode;
  /** Host dialogs mounted once under the page. */
  footer?: ReactNode;
}) {
  const { goToTab } = useResumeWorkbenchActions();
  return (
    <div
      className="flex h-full min-h-0 flex-1 flex-col overflow-hidden"
      data-test="resume-workbench"
    >
      <nav
        className="flex h-10 shrink-0 items-center gap-1 border-b border-border/60 px-3"
        data-test="resume-workbench-ai-nav"
      >
        {tabs.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => void goToTab(item.value)}
            className={cn(
              "rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground",
              item.value === "ai" && "bg-base-200 text-foreground",
            )}
            data-test={item.value === "prompt" ? "resume-prompt-tab-trigger" : undefined}
          >
            {item.label}
          </button>
        ))}
        {navExtra ? <div className="ml-auto">{navExtra}</div> : null}
      </nav>
      <div className="min-h-0 flex-1">
        <EventSourcedResumeAiTab lab={lab} renderPublish={renderPublish} />
      </div>
      {footer}
    </div>
  );
}
