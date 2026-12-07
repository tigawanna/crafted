import { ResumeWorkbench } from "@/components/resume/workbench/ResumeWorkbench";
import { workbenchTabSchema } from "@/features/agentic-tools/resume-tool-schemas";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { ResumeWorkbenchView } from "./-components/resume-workbench/ResumeWorkbenchView";

const tabSchema = workbenchTabSchema.default("edit").catch("edit");

export const Route = createFileRoute("/_dashboard/resumes/$resumeId/")({
  component: RouteComponent,
  ssr: false,
  validateSearch: (search) => z.object({ tab: tabSchema }).parse(search),
  head: () => ({
    meta: [{ title: "Résumé workbench", description: "Local-first résumé workbench" }],
  }),
});

function RouteComponent() {
  const { resumeId } = Route.useParams();
  const { tab } = Route.useSearch();
  return (
    <ResumeWorkbench key={resumeId} resumeId={resumeId}>
      <ResumeWorkbenchView tab={tab} />
    </ResumeWorkbench>
  );
}
