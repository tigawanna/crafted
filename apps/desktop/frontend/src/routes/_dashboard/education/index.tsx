import { EducationList } from "@/components/library/education/EducationList";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/education/")({
  component: EducationList,
  validateSearch: (search) => resumeFilteredListSearchSchema.parse(search),
});
