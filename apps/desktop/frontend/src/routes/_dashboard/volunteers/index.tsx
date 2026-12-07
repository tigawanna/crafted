import { VolunteerList } from "@/components/library/volunteers/VolunteerList";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/volunteers/")({
  component: VolunteerList,
  validateSearch: (search) => resumeFilteredListSearchSchema.parse(search),
});
