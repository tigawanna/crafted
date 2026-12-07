/* Workbench tabs every host can offer; pass them to `ResumeWorkbenchView` `panels`. */
import type { ReactNode } from "react";
import { ResumeJsonTab } from "./json-editor/ResumeJsonTab";
import { ResumePreviewTab } from "./preview/ResumePreviewTab";
import type { WorkbenchPanel } from "./ResumeWorkbenchView";
import { ResumePromptTab } from "./tabs/ResumePromptTab";

/** `actions` sit after Download (web: Make public). */
export function previewWorkbenchPanel({ actions }: { actions?: ReactNode } = {}): WorkbenchPanel {
  return {
    value: "preview",
    label: "Preview",
    content: <ResumePreviewTab actions={actions} />,
  };
}

export function jsonWorkbenchPanel(): WorkbenchPanel {
  return {
    value: "json",
    label: "JSON",
    content: <ResumeJsonTab />,
    forceMount: true,
    className: "max-w-[98%]",
  };
}

export function promptWorkbenchPanel(): WorkbenchPanel {
  return {
    value: "prompt",
    label: "Prompt",
    content: <ResumePromptTab />,
    triggerDataTest: "resume-prompt-tab-trigger",
  };
}
