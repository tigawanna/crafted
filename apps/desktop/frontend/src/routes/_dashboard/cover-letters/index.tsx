import { CoverLetterList } from "@/components/cover-letter/CoverLetterList";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/cover-letters/")({
  component: CoverLetterList,
  validateSearch: (search) => resumeFilteredListSearchSchema.parse(search),
});
