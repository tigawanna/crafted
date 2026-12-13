/* Cards view: each answer as its autosaving editor, labelled with its job. */
import type { ApplicationAnswer, Job } from "@repo/app-db/schemas";
import { ApplicationAnswerEditor } from "../ApplicationAnswerEditor";
import { JobLink } from "./JobLink";

export function AnswerCards({
  rows,
  jobById,
  showJob,
  numberFrom,
}: {
  rows: ApplicationAnswer[];
  jobById: Map<string, Job>;
  /** Off when the list is already filtered to one job. */
  showJob: boolean;
  /** Q-number of the first row when the page is one form in order; null hides numbers. */
  numberFrom: number | null;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2" data-test="application-answers-cards">
      {rows.map((row, index) => (
        <div key={row.id} className="flex min-w-0 flex-col gap-1">
          {showJob ? (
            <div className="text-muted-foreground px-1 text-xs">
              <JobLink job={row.jobId ? jobById.get(row.jobId) : undefined} />
            </div>
          ) : null}
          <ApplicationAnswerEditor
            row={row}
            number={numberFrom === null ? undefined : numberFrom + index}
          />
        </div>
      ))}
    </div>
  );
}
