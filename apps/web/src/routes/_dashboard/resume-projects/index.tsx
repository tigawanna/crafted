import { createFileRoute } from "@tanstack/react-router";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { ProjectList } from "@/components/library/resume-projects/ProjectList";
import { ImportFromLegacyButton } from "../-components/ImportFromLegacyButton";

export const Route = createFileRoute("/_dashboard/resume-projects/")({
  component: RouteComponent,
  ssr: false,
  validateSearch: (search) => resumeFilteredListSearchSchema.parse(search),
  head: () => ({
    meta: [{ title: "Projects", description: "Projects in your local library." }],
  }),
});

function RouteComponent() {
  return <ProjectList extraActions={<ImportFromLegacyButton importer="projects" />} />;
}
