import { createFileRoute } from "@tanstack/react-router";
import { AssistantSkillPage } from "@/components/assistant-skills/AssistantSkillPage";
import { eventSourcedListSearchSchema } from "@repo/app-db/query/list-search";

export const Route = createFileRoute("/_dashboard/assistant-skills/")({
  component: RouteComponent,
  ssr: false,
  validateSearch: (search) => eventSourcedListSearchSchema.parse(search),
  head: () => ({
    meta: [
      {
        title: "Assistant skills",
        description: "Instructions the résumé assistants follow when they rewrite and tailor.",
      },
    ],
  }),
});

function RouteComponent() {
  return <AssistantSkillPage />;
}
