import { createFileRoute } from "@tanstack/react-router";
import { AssistantSkillFullPage } from "@/components/assistant-skills/AssistantSkillFullPage";

export const Route = createFileRoute("/_dashboard/assistant-skills/$skillId/")({
  component: RouteComponent,
  ssr: false,
  head: () => ({
    meta: [
      {
        title: "Assistant skill",
        description: "Edit a long assistant skill on its own page.",
      },
    ],
  }),
});

function RouteComponent() {
  const { skillId } = Route.useParams();
  return <AssistantSkillFullPage key={skillId} skillId={skillId} />;
}
