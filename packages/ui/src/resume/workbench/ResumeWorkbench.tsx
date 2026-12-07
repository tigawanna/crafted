/* Loads one résumé from the host AppDb and mounts its workbench, or shows not-found. */
import { RouterPendingComponent } from "@repo/libs/tanstack/router/RouterPendingComponent";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, FileX } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../../ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "../../ui/empty";
import { ResumeWorkbenchProvider } from "./ResumeWorkbenchProvider";
import { useResumeDetail } from "./use-resume-detail";

/** Mount with `key={resumeId}`; `children` is the host's workbench view. */
export function ResumeWorkbench({ resumeId, children }: { resumeId: string; children: ReactNode }) {
  const { db, detail, snapshots, isLoading } = useResumeDetail({ resumeId });

  if (isLoading) {
    return <RouterPendingComponent />;
  }

  if (!detail) {
    return (
      <Empty className="border-border/40 border" data-test="resume-not-found">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FileX />
          </EmptyMedia>
          <EmptyTitle>Résumé not found</EmptyTitle>
          <EmptyDescription>
            This local résumé doesn&apos;t exist or may have been deleted.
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

  return (
    <ResumeWorkbenchProvider db={db} detail={detail} snapshots={snapshots}>
      {children}
    </ResumeWorkbenchProvider>
  );
}
