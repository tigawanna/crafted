import { CoverLetterPage } from "@/components/cover-letter/CoverLetterPage";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/cover-letters/$coverLetterId/")({
  component: RouteComponent,
});

function RouteComponent() {
  const { coverLetterId } = Route.useParams();
  // `key` remounts the page per letter, so editor state never carries across letters.
  return <CoverLetterPage key={coverLetterId} coverLetterId={coverLetterId} />;
}
