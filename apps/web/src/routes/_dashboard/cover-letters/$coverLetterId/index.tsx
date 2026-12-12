import { createFileRoute } from "@tanstack/react-router";
import { CoverLetterPage } from "@/components/cover-letter/CoverLetterPage";

export const Route = createFileRoute("/_dashboard/cover-letters/$coverLetterId/")({
  component: RouteComponent,
  ssr: false,
  head: () => ({
    meta: [{ title: "Cover letter", description: "Edit, copy, or export a cover letter." }],
  }),
});

function RouteComponent() {
  const { coverLetterId } = Route.useParams();
  return <CoverLetterPage key={coverLetterId} coverLetterId={coverLetterId} />;
}
