/* Workbench tabs every host can offer; pass them to `ResumeWorkbenchView` `panels`. */
import { ResumeJsonTab } from "./json-editor/ResumeJsonTab";
import type { WorkbenchPanel } from "./ResumeWorkbenchView";
import { ResumePromptTab } from "./tabs/ResumePromptTab";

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
