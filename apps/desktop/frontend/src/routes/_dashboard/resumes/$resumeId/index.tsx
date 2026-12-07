import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { useAppDb } from "@repo/app-db/react";
import { workbenchTabSchema } from "@repo/isomorphic/agentic/tool-schemas/resume/index";
import { eq, useLiveQuery } from "@tanstack/react-db";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, FileText } from "lucide-react";
import { z } from "zod";

const tabSchema = workbenchTabSchema.default("edit").catch("edit");

export const Route = createFileRoute("/_dashboard/resumes/$resumeId/")({
  component: ResumeWorkbenchPlaceholder,
  validateSearch: (search) => z.object({ tab: tabSchema }).parse(search),
});

/** Same path and search as web; the shared workbench replaces this with the editor move. */
function ResumeWorkbenchPlaceholder() {
  const { resumeId } = Route.useParams();
  const db = useAppDb();
  const { data } = useLiveQuery(
    (q) => q.from({ resume: db.collections.resume }).where(({ resume }) => eq(resume.id, resumeId)),
    [resumeId],
  );
  const resume = data?.[0];

  return (
    <Empty className="border-border/40 border" data-test="desktop-resume-workbench-pending">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileText />
        </EmptyMedia>
        <EmptyTitle>{resume ? resume.name || resume.fullName : "Résumé"}</EmptyTitle>
        <EmptyDescription>
          The résumé editor is not on desktop yet. The list, library pages, and data are shared; the
          editor moves over next.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild variant="outline" size="sm">
          <Link to="/resumes">
            <ArrowLeft className="size-4" />
            Back to résumés
          </Link>
        </Button>
      </EmptyContent>
    </Empty>
  );
}
