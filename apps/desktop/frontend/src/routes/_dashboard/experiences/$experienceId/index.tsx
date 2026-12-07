import { ExperienceDetailPage } from "@/components/library/experiences/detail/ExperienceDetailPage";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/experiences/$experienceId/")({
  component: RouteComponent,
});

function RouteComponent() {
  const { experienceId } = Route.useParams();
  return <ExperienceDetailPage key={experienceId} experienceId={experienceId} />;
}
