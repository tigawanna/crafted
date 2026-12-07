import { createFileRoute } from "@tanstack/react-router";
import { eventSourcedListSearchSchema } from "@repo/app-db/query/list-search";
import { ResumeList } from "@/components/library/resumes/ResumeList";
import { ImportFromLegacyButton } from "../-components/ImportFromLegacyButton";
import { ImportResumeJsonButton } from "./-components/ImportResumeJsonButton";

export const Route = createFileRoute("/_dashboard/resumes/")({
  component: RouteComponent,
  ssr: false,
  validateSearch: (search) => eventSourcedListSearchSchema.parse(search),
  head: () => ({
    meta: [
      {
        title: "Résumés",
        description: "Local-first résumés stored in your event-sourced collection.",
      },
    ],
  }),
});

function RouteComponent() {
  return (
    <ResumeList
      extraActions={
        <>
          <ImportFromLegacyButton importer="resumes" />
          <ImportResumeJsonButton />
        </>
      }
    />
  );
}
