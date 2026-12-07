import { createFileRoute } from "@tanstack/react-router";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { LinkList } from "@/components/library/links/LinkList";
import { ImportFromLegacyButton } from "../-components/ImportFromLegacyButton";

export const Route = createFileRoute("/_dashboard/links/")({
  component: RouteComponent,
  ssr: false,
  validateSearch: (search) => resumeFilteredListSearchSchema.parse(search),
  head: () => ({
    meta: [{ title: "Links", description: "Profile and portfolio links in your local library." }],
  }),
});

function RouteComponent() {
  return <LinkList extraActions={<ImportFromLegacyButton importer="links" />} />;
}
