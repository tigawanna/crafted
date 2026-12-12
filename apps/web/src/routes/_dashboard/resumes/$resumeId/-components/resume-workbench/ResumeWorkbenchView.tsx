/* Web workbench: the shared shell and tabs plus preview, AI, and the actions sheet. */
import { ResumeWorkbenchView as SharedWorkbenchView } from "@/components/resume/workbench/ResumeWorkbenchView";
import { useWorkbenchDocument } from "@/components/resume/workbench/workbench-context";
import { useResumeWorkspace } from "@/components/resume/resume-workspace/ResumeWorkspaceContext";
import type { WorkbenchTab } from "@/features/agentic-tools/resume-tool-schemas";
import type { ReactNode } from "react";
import type { ResumeDocumentV1 } from "@repo/isomorphic/resume/schema";
import {
  ResumeAiWorkbenchView,
  aiWorkbenchPanel,
  type AiWorkbenchTab,
} from "@/components/ai/resume-ai/ResumeAiWorkbench";
import { ImportResumeJsonDialog } from "@/components/resume/workbench/ImportResumeJsonDialog";
import {
  jsonWorkbenchPanel,
  previewWorkbenchPanel,
  promptWorkbenchPanel,
} from "@/components/resume/workbench/panels";
import { ResumeActionsSheet } from "../ResumeActionsSheet";
import { PublishResumeButton } from "../PublishResumeButton";

const WORKBENCH_TABS: AiWorkbenchTab[] = [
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
  const doc = useWorkbenchDocument();

  if (tab === "ai") {
    return (
      <ResumeAiWorkbenchView
        tabs={WORKBENCH_TABS}
        lab={lab}
        renderPublish={renderAiPreviewPublish}
        navExtra={navExtra}
        footer={<ImportResumeJsonDialog />}
      />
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
        aiWorkbenchPanel({ lab, renderPublish: renderAiPreviewPublish }),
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
