import { createFileRoute } from "@tanstack/react-router";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { SummaryList } from "@/components/library/summaries/SummaryList";
import { ImportFromLegacyButton } from "../-components/ImportFromLegacyButton";

export const Route = createFileRoute("/_dashboard/summaries/")({
  component: RouteComponent,
  ssr: false,
  validateSearch: (search) => resumeFilteredListSearchSchema.parse(search),
  head: () => ({
    meta: [{ title: "Summaries", description: "Professional summaries in your local library." }],
  }),
});

function RouteComponent() {
  return <SummaryList extraActions={<ImportFromLegacyButton importer="summaries" />} />;
}
