import { createFileRoute } from "@tanstack/react-router";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { CertificationList } from "@/components/library/certifications/CertificationList";
import { ImportFromLegacyButton } from "../-components/ImportFromLegacyButton";

export const Route = createFileRoute("/_dashboard/certifications/")({
  component: RouteComponent,
  ssr: false,
  validateSearch: (search) => resumeFilteredListSearchSchema.parse(search),
  head: () => ({
    meta: [{ title: "Certifications", description: "Certifications in your local library." }],
  }),
});

function RouteComponent() {
  return <CertificationList extraActions={<ImportFromLegacyButton importer="certifications" />} />;
}
