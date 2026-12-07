import { LanguageList } from "@/components/library/languages/LanguageList";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/languages/")({
  component: LanguageList,
  validateSearch: (search) => resumeFilteredListSearchSchema.parse(search),
});
