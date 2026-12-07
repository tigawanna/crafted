import { ExperienceList } from "@/components/library/experiences/ExperienceList";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/experiences/")({
  component: ExperienceList,
  validateSearch: (search) => resumeFilteredListSearchSchema.parse(search),
});
