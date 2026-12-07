import { createFileRoute, redirect } from "@tanstack/react-router";
import { eventSourcedListSearchSchema } from "@repo/app-db/query/list-search";
import { PublicResumeList } from "./-components/PublicResumeList";

export const Route = createFileRoute("/_dashboard/admin/public-resumes/")({
  beforeLoad: ({ context }) => {
    if (context.viewer?.user?.role !== "admin") {
      throw redirect({ to: "/dashboard" });
    }
  },
  component: RouteComponent,
  validateSearch: (search) => eventSourcedListSearchSchema.parse(search),
  head: () => ({
    meta: [
      {
        title: "Public résumés",
        description: "Every published résumé snapshot on the server.",
      },
    ],
  }),
});

function RouteComponent() {
  return <PublicResumeList />;
}
