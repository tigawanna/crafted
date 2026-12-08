import { ResumeEventsView } from "@/components/resume/history/ResumeEventsView";
import { createFileRoute } from "@tanstack/react-router";

/** Same path as web: the full history behind a résumé, with squash and restore. */
export const Route = createFileRoute("/_dashboard/resumes/$resumeId/events/")({
  component: RouteComponent,
});

function RouteComponent() {
  const { resumeId } = Route.useParams();
  return <ResumeEventsView key={resumeId} resumeId={resumeId} />;
}
