/* Web workbench: the shared shell plus preview, JSON, prompt, AI, and the actions sheet. */
import { ResumeWorkbenchView as SharedWorkbenchView } from "@/components/resume/workbench/ResumeWorkbenchView";
import { TemplatePicker } from "@/components/resume/TemplatePicker";
import {
  useResumeWorkbenchActions,
  useWorkbenchDocument,
  useWorkbenchTemplate,
} from "@/components/resume/workbench/workbench-context";
import { useResumeWorkspace } from "@/components/resume/resume-workspace/ResumeWorkspaceContext";
import type { WorkbenchTab } from "@/features/agentic-tools/resume-tool-schemas";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";
import { EventSourcedResumeAiTab } from "../../../../-ai/-components/EventSourcedResumeAiTab";
import { ImportResumeJsonDialog } from "../ImportResumeJsonDialog";
import { ResumeJsonTab } from "../resume-json-editor";
import { ResumeActionsSheet } from "../ResumeActionsSheet";
import { ResumePreviewView } from "../ResumePreviewTab";
import { ResumePromptTab } from "../ResumePromptTab";

const WORKBENCH_TABS: Array<{ value: WorkbenchTab; label: string }> = [
  { value: "edit", label: "Edit" },
  { value: "preview", label: "Preview" },
  { value: "json", label: "JSON" },
  { value: "prompt", label: "Prompt" },
  { value: "ai", label: "AI" },
];

export function ResumeWorkbenchView({
  tab,
  lab,
  navExtra,
}: {
  tab: WorkbenchTab;
  /** Dev chat lab only. Production leaves this unset. */
  lab?: { connection: string; preset: string };
  /** Extra controls on the AI tab row, used by the chat lab. */
  navExtra?: ReactNode;
}) {
  const { resume } = useResumeWorkspace();
  const { templateId } = useWorkbenchTemplate();
  const { goToTab, pickTemplate } = useResumeWorkbenchActions();
  const doc = useWorkbenchDocument();

  if (tab === "ai") {
    return (
      <div
        className="flex h-full min-h-0 flex-1 flex-col overflow-hidden"
        data-test="resume-workbench"
      >
        <nav
          className="flex h-10 shrink-0 items-center gap-1 border-b border-border/60 px-3"
          data-test="resume-workbench-ai-nav"
        >
          {WORKBENCH_TABS.map((item) => (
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
          <EventSourcedResumeAiTab lab={lab} />
        </div>
        <ImportResumeJsonDialog />
      </div>
    );
  }

  return (
    <SharedWorkbenchView
      tab={tab}
      headerActions={<ResumeActionsSheet />}
      footer={<ImportResumeJsonDialog />}
      panels={[
        {
          value: "preview",
          label: "Preview",
          content: (
            <>
              <div className="mb-4">
                <TemplatePicker selected={templateId} onSelect={pickTemplate} />
              </div>
              <ResumePreviewView
                resumeName={resume.name}
                selectedTemplate={templateId}
                doc={doc}
                resumeId={resume.id}
              />
            </>
          ),
        },
        {
          value: "json",
          label: "JSON",
          content: <ResumeJsonTab />,
          forceMount: true,
          className: "max-w-[98%]",
        },
        {
          value: "prompt",
          label: "Prompt",
          content: <ResumePromptTab />,
          triggerDataTest: "resume-prompt-tab-trigger",
        },
        { value: "ai", label: "AI", content: <EventSourcedResumeAiTab lab={lab} /> },
      ]}
    />
  );
}
