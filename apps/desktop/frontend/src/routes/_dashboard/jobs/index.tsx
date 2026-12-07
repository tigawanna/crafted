import { JobList } from "@/components/library/jobs/JobList";
import { eventSourcedListSearchSchema } from "@repo/app-db/query/list-search";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/jobs/")({
  component: JobList,
  validateSearch: (search) => eventSourcedListSearchSchema.parse(search),
});
