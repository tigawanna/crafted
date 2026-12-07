import { createFileRoute } from "@tanstack/react-router";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { EducationList } from "@/components/library/education/EducationList";
import { ImportFromLegacyButton } from "../-components/ImportFromLegacyButton";

export const Route = createFileRoute("/_dashboard/education/")({
  component: RouteComponent,
  ssr: false,
  validateSearch: (search) => resumeFilteredListSearchSchema.parse(search),
  head: () => ({
    meta: [{ title: "Education", description: "Education entries in your local library." }],
  }),
});

function RouteComponent() {
  return <EducationList extraActions={<ImportFromLegacyButton importer="education" />} />;
}
