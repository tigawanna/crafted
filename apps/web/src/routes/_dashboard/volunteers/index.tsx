import { createFileRoute } from "@tanstack/react-router";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { VolunteerList } from "@/components/library/volunteers/VolunteerList";
import { ImportFromLegacyButton } from "../-components/ImportFromLegacyButton";

export const Route = createFileRoute("/_dashboard/volunteers/")({
  component: RouteComponent,
  ssr: false,
  validateSearch: (search) => resumeFilteredListSearchSchema.parse(search),
  head: () => ({
    meta: [{ title: "Volunteers", description: "Volunteer roles in your local library." }],
  }),
});

function RouteComponent() {
  return <VolunteerList extraActions={<ImportFromLegacyButton importer="volunteers" />} />;
}
