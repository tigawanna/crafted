import { JobDetailPage } from "@/components/library/jobs/detail/JobDetailPage";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/jobs/$jobId/")({
  component: RouteComponent,
});

function RouteComponent() {
  const { jobId } = Route.useParams();
  return <JobDetailPage key={jobId} jobId={jobId} />;
}
