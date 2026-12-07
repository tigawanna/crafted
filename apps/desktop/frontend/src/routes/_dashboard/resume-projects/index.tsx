import { ProjectList } from "@/components/library/resume-projects/ProjectList";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/resume-projects/")({
  component: ProjectList,
  validateSearch: (search) => resumeFilteredListSearchSchema.parse(search),
});
