import { SummaryList } from "@/components/library/summaries/SummaryList";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/summaries/")({
  component: SummaryList,
  validateSearch: (search) => resumeFilteredListSearchSchema.parse(search),
});
