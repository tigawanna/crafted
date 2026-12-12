import { AssistantSkillPage } from "@/components/assistant-skills/AssistantSkillPage";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/assistant-skills/")({
  component: AssistantSkillPage,
});
