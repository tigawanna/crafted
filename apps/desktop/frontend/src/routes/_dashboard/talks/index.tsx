import { TalkList } from "@/components/library/talks/TalkList";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/talks/")({
  component: TalkList,
  validateSearch: (search) => resumeFilteredListSearchSchema.parse(search),
});
