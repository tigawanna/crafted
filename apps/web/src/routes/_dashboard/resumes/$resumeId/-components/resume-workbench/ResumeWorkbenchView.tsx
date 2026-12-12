/* Web workbench: the shared shell and tabs plus preview, AI, and the actions sheet. */
import { ResumeWorkbenchView as SharedWorkbenchView } from "@/components/resume/workbench/ResumeWorkbenchView";
import {
  useResumeWorkbenchActions,
  useWorkbenchDocument,
} from "@/components/resume/workbench/workbench-context";
import { useResumeWorkspace } from "@/components/resume/resume-workspace/ResumeWorkspaceContext";
import type { WorkbenchTab } from "@/features/agentic-tools/resume-tool-schemas";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";
import type { ResumeDocumentV1 } from "@repo/isomorphic/resume/schema";
import { EventSourcedResumeAiTab } from "@/components/ai/resume-ai/EventSourcedResumeAiTab";
import { ImportResumeJsonDialog } from "@/components/resume/workbench/ImportResumeJsonDialog";
import {
  jsonWorkbenchPanel,
  previewWorkbenchPanel,
  promptWorkbenchPanel,
} from "@/components/resume/workbench/panels";
import { ResumeActionsSheet } from "../ResumeActionsSheet";
import { PublishResumeButton } from "../PublishResumeButton";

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
  const { goToTab } = useResumeWorkbenchActions();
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
          <EventSourcedResumeAiTab lab={lab} renderPublish={renderAiPreviewPublish} />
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
        previewWorkbenchPanel({
          actions: (
            <PublishResumeButton
              sourceResumeId={resume.id}
              title={resume.name}
              document={doc}
              className="h-8"
            />
          ),
        }),
        jsonWorkbenchPanel(),
        promptWorkbenchPanel(),
        {
          value: "ai",
          label: "AI",
          content: <EventSourcedResumeAiTab lab={lab} renderPublish={renderAiPreviewPublish} />,
        },
      ]}
    />
  );
}

/** The AI preview's publish control: web publishes through Nest, so the shared tab takes it as a slot. */
function renderAiPreviewPublish({
  resumeId,
  title,
  document,
}: {
  resumeId: string;
  title: string;
  document: ResumeDocumentV1;
}) {
  return (
    <PublishResumeButton
      sourceResumeId={resumeId}
      title={title}
      document={document}
      className="h-7 border-transparent bg-transparent px-2 text-muted-foreground shadow-none hover:bg-muted"
    />
  );
}
