import { ResumeActionsSheet } from "@/components/resume/workbench/actions/ResumeActionsSheet";
import { ImportResumeJsonDialog } from "@/components/resume/workbench/ImportResumeJsonDialog";
import { ResumeWorkbench } from "@/components/resume/workbench/ResumeWorkbench";
import {
  jsonWorkbenchPanel,
  previewWorkbenchPanel,
  promptWorkbenchPanel,
} from "@/components/resume/workbench/panels";
import { ResumeWorkbenchView } from "@/components/resume/workbench/ResumeWorkbenchView";
import { workbenchTabSchema } from "@repo/isomorphic/agentic/tool-schemas/resume/index";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const tabSchema = workbenchTabSchema.default("edit").catch("edit");

/** Same path and search as web. Desktop offers every tab but AI (phase 4). */
export const Route = createFileRoute("/_dashboard/resumes/$resumeId/")({
  component: RouteComponent,
  validateSearch: (search) => z.object({ tab: tabSchema }).parse(search),
});

function RouteComponent() {
  const { resumeId } = Route.useParams();
  const { tab } = Route.useSearch();
  return (
    <ResumeWorkbench key={resumeId} resumeId={resumeId}>
      <ResumeWorkbenchView
        tab={tab}
        panels={[previewWorkbenchPanel(), jsonWorkbenchPanel(), promptWorkbenchPanel()]}
        headerActions={<ResumeActionsSheet />}
        footer={<ImportResumeJsonDialog />}
      />
    </ResumeWorkbench>
  );
}
