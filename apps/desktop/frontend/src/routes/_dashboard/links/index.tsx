import { LinkList } from "@/components/library/links/LinkList";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/links/")({
  component: LinkList,
  validateSearch: (search) => resumeFilteredListSearchSchema.parse(search),
});
