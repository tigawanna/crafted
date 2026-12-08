/* Web actions sheet: the shared sheet plus sign-in (signed out) or Make public (signed in). */
import { ResumeActionsSheet as SharedActionsSheet } from "@/components/resume/workbench/actions/ResumeActionsSheet";
import { useResumeWorkspace } from "@/components/resume/resume-workspace/ResumeWorkspaceContext";
import { useWorkbenchDocument } from "@/components/resume/workbench/workbench-context";
import { Button } from "@/components/ui/button";
import { useViewer } from "@/data-access-layer/auth/viewer";
import { Link } from "@tanstack/react-router";
import { RefreshCwOff } from "lucide-react";
import { PublishResumeButton } from "./PublishResumeButton";

export function ResumeActionsSheet() {
  const { viewer } = useViewer();
  const { resume } = useResumeWorkspace();
  const resumeDocument = useWorkbenchDocument();
  const signedIn = Boolean(viewer.user?.id);

  return (
    <SharedActionsSheet
      headerExtra={
        signedIn ? null : (
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="h-7 w-auto shrink-0 gap-1 px-1.5"
            data-test="publish-resume-signin"
          >
            <Link
              to="/auth"
              search={{ returnTo: `/resumes/${resume.id}` }}
              aria-label="Not signed in. Sign in to share"
              title="Not signed in. Sign in to share"
            >
              <RefreshCwOff className="text-base-content size-4" strokeWidth={2.25} />
              <span className="text-xs font-medium">Sign in</span>
            </Link>
          </Button>
        )
      }
      extraActions={
        signedIn ? (
          <PublishResumeButton
            sourceResumeId={resume.id}
            title={resume.name}
            document={resumeDocument}
            className="col-span-2 h-9 justify-start gap-2 px-2.5 text-sm"
          />
        ) : null
      }
    />
  );
}
