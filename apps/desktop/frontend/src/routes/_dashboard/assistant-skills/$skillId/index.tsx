import { AssistantSkillFullPage } from "@/components/assistant-skills/AssistantSkillFullPage";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/assistant-skills/$skillId/")({
  component: RouteComponent,
});

function RouteComponent() {
  const { skillId } = Route.useParams();
  return <AssistantSkillFullPage key={skillId} skillId={skillId} />;
}
