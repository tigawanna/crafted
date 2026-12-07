import { ResumeList } from "@/components/library/resumes/ResumeList";
import { eventSourcedListSearchSchema } from "@repo/app-db/query/list-search";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/resumes/")({
  component: ResumeList,
  validateSearch: (search) => eventSourcedListSearchSchema.parse(search),
});
