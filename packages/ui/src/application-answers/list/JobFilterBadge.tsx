/* The "one job" filter chip: shows which application, and clears back to every job. */
import { Badge } from "../../ui/badge";
import { jobListLabel } from "@repo/app-db/rows/jobs/job-rows";
import type { Job } from "@repo/app-db/schemas";
import { useNavigate } from "@tanstack/react-router";
import { X } from "lucide-react";

export function JobFilterBadge({ job }: { job: Job | undefined }) {
  // Plain useNavigate with `to: "."`: the route-scoped one types search as `never` without a registered router.
  const navigate = useNavigate();
  return (
    <Badge variant="secondary" className="gap-1 py-1" data-test="answers-job-filter">
      {job ? jobListLabel(job) : "One job"}
      <button
        type="button"
        aria-label="Show answers for every job"
        onClick={() =>
          void navigate({
            to: ".",
            search: (prev: Record<string, unknown>) => ({
              ...prev,
              jobId: undefined,
              sortBy: undefined,
              sortDirection: undefined,
              page: undefined,
            }),
          })
        }
      >
        <X className="size-3" />
      </button>
    </Badge>
  );
}
