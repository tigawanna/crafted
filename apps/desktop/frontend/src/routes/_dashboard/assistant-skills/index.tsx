import { AssistantSkillPage } from "@/components/assistant-skills/AssistantSkillPage";
import { eventSourcedListSearchSchema } from "@repo/app-db/query/list-search";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/assistant-skills/")({
  component: AssistantSkillPage,
  /** Same search as web: q, page, view, sort and hidden columns. */
  validateSearch: (search) => eventSourcedListSearchSchema.parse(search),
});
