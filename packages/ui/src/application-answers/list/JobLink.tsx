/* A job's name that filters the list to that application's answers. */
import { jobListLabel } from "@repo/app-db/rows/jobs/job-rows";
import type { Job } from "@repo/app-db/schemas";
import { Link } from "@tanstack/react-router";

export function JobLink({ job }: { job: Job | undefined }) {
  if (!job) return <span className="text-muted-foreground">No job linked</span>;
  return (
    <Link
      to="/application-answers"
      search={{ jobId: job.id }}
      className="block truncate hover:underline"
      data-test={`answers-job-link-${job.id}`}
    >
      {jobListLabel(job)}
    </Link>
  );
}
