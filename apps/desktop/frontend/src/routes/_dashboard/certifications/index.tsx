import { CertificationList } from "@/components/library/certifications/CertificationList";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/certifications/")({
  component: CertificationList,
  validateSearch: (search) => resumeFilteredListSearchSchema.parse(search),
});
