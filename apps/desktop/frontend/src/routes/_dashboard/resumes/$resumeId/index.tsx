import { ResumeActionsSheet } from "@/components/resume/workbench/actions/ResumeActionsSheet";
import { ImportResumeJsonDialog } from "@/components/resume/workbench/ImportResumeJsonDialog";
import { ResumeWorkbench } from "@/components/resume/workbench/ResumeWorkbench";
import {
  jsonWorkbenchPanel,
  previewWorkbenchPanel,
  promptWorkbenchPanel,
} from "@/components/resume/workbench/panels";
import { ResumeWorkbenchView } from "@/components/resume/workbench/ResumeWorkbenchView";
import {
  ResumeAiWorkbenchView,
  aiWorkbenchPanel,
  type AiWorkbenchTab,
} from "@/components/ai/resume-ai/ResumeAiWorkbench";
import { openExternal } from "@/modules/desktop-shell/open-external";
import { workbenchTabSchema } from "@repo/isomorphic/agentic/tool-schemas/resume/index";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const tabSchema = workbenchTabSchema.default("edit").catch("edit");

const WORKBENCH_TABS: AiWorkbenchTab[] = [
  { value: "edit", label: "Edit" },
  { value: "preview", label: "Preview" },
  { value: "json", label: "JSON" },
  { value: "prompt", label: "Prompt" },
  { value: "ai", label: "AI" },
];

/** Same path and search as web. AI runs in the WebView with the user's own key; no publishing yet. */
export const Route = createFileRoute("/_dashboard/resumes/$resumeId/")({
  component: RouteComponent,
  validateSearch: (search) => z.object({ tab: tabSchema }).parse(search),
});

function RouteComponent() {
  const { resumeId } = Route.useParams();
  const { tab } = Route.useSearch();
  return (
    <ResumeWorkbench key={resumeId} resumeId={resumeId}>
      {tab === "ai" ? (
        <ResumeAiWorkbenchView tabs={WORKBENCH_TABS} footer={<ImportResumeJsonDialog />} />
      ) : (
        <ResumeWorkbenchView
          tab={tab}
          panels={[
            previewWorkbenchPanel(),
            jsonWorkbenchPanel(),
            promptWorkbenchPanel({ openExternal }),
            aiWorkbenchPanel(),
          ]}
          headerActions={<ResumeActionsSheet />}
          footer={<ImportResumeJsonDialog />}
        />
      )}
    </ResumeWorkbench>
  );
}
