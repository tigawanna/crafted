/* Preview tab wired to the workbench: template picker plus the preview of the page's document. */
import type { ReactNode } from "react";
import { TemplatePicker } from "../../TemplatePicker";
import { useResumeWorkspace } from "../../resume-workspace/ResumeWorkspaceContext";
import {
  useResumeWorkbenchActions,
  useWorkbenchDocument,
  useWorkbenchTemplate,
} from "../workbench-context";
import { ResumePreviewView } from "./ResumePreviewView";

export function ResumePreviewTab({ actions }: { actions?: ReactNode }) {
  const { resume } = useResumeWorkspace();
  const { templateId } = useWorkbenchTemplate();
  const { pickTemplate } = useResumeWorkbenchActions();
  const doc = useWorkbenchDocument();

  return (
    <>
      <div className="mb-4">
        <TemplatePicker selected={templateId} onSelect={pickTemplate} />
      </div>
      <ResumePreviewView
        resumeName={resume.name}
        selectedTemplate={templateId}
        doc={doc}
        actions={actions}
      />
    </>
  );
}
