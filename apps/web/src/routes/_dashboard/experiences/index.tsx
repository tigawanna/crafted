import { createFileRoute } from "@tanstack/react-router";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { ExperienceList } from "@/components/library/experiences/ExperienceList";
import { ImportFromLegacyButton } from "../-components/ImportFromLegacyButton";

export const Route = createFileRoute("/_dashboard/experiences/")({
  component: RouteComponent,
  ssr: false,
  validateSearch: (search) => resumeFilteredListSearchSchema.parse(search),
  head: () => ({
    meta: [{ title: "Experiences", description: "Work experiences in your local library." }],
  }),
});

function RouteComponent() {
  return <ExperienceList extraActions={<ImportFromLegacyButton importer="experiences" />} />;
}
