import { createFileRoute } from "@tanstack/react-router";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { LanguageList } from "@/components/library/languages/LanguageList";

export const Route = createFileRoute("/_dashboard/languages/")({
  component: RouteComponent,
  ssr: false,
  validateSearch: (search) => resumeFilteredListSearchSchema.parse(search),
  head: () => ({
    meta: [
      {
        title: "Languages",
        description: "Languages in your local library (not yet attached to a résumé).",
      },
    ],
  }),
});

function RouteComponent() {
  return <LanguageList />;
}
