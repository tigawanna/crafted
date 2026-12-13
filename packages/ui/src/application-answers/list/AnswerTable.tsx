/* Table view: question, answer, job, size and age, with copy and delete per row. */
import {
  answerWordCount,
  deleteApplicationAnswer,
} from "@repo/app-db/rows/application-answer-rows";
import { jobListLabel } from "@repo/app-db/rows/jobs/job-rows";
import { useAppDb } from "@repo/app-db/react";
import type { ApplicationAnswer, Job } from "@repo/app-db/schemas";
import { formatLocaleDate } from "@repo/utils/date-helpers";
import { unwrapUnknownError } from "@repo/utils/errors";
import { useNavigate } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { CopyTextButton } from "../../custom-ui/CopyTextButton";
import { ResponsiveEntityTable } from "../../library/ResponsiveEntityTable";
import { TruncatedWithTooltip } from "../../library/TruncatedWithTooltip";
import { Button } from "../../ui/button";
import { JobLink } from "./JobLink";

export function AnswerTable({
  rows,
  jobById,
  defaultSortBy,
  defaultSortDirection,
}: {
  rows: ApplicationAnswer[];
  jobById: Map<string, Job>;
  defaultSortBy: string;
  defaultSortDirection: "asc" | "desc";
}) {
  const db = useAppDb();
  const navigate = useNavigate();
  const jobOf = (row: ApplicationAnswer) => (row.jobId ? jobById.get(row.jobId) : undefined);

  // Editing happens in the cards view: open this row's application there.
  function openInCards(row: ApplicationAnswer) {
    void navigate({
      to: ".",
      search: (prev: Record<string, unknown>) => ({
        ...prev,
        view: undefined,
        page: undefined,
        jobId: row.jobId ?? undefined,
        // A job shows its whole form; a loose answer is found by its question.
        q: row.jobId ? undefined : row.question,
        sortBy: undefined,
        sortDirection: undefined,
      }),
    });
  }

  function handleDelete(id: string) {
    try {
      deleteApplicationAnswer(db, id);
      toast.success("Question deleted");
    } catch (err: unknown) {
      toast.error("Failed to delete", { description: unwrapUnknownError(err).message });
    }
  }

  return (
    <ResponsiveEntityTable
      rows={rows}
      tableClassName="table-fixed"
      defaultSortBy={defaultSortBy}
      defaultSortDirection={defaultSortDirection}
      columns={[
        {
          id: "question",
          header: "Question",
          headClassName: "w-[30%]",
          className: "max-w-0 w-[30%]",
          cell: (row) => (
            <button
              type="button"
              className="block w-full truncate text-left font-medium hover:underline"
              onClick={() => openInCards(row)}
              data-test={`answer-open-${row.id}`}
            >
              {row.question || "Untitled question"}
            </button>
          ),
        },
        {
          id: "answer",
          header: "Answer",
          sortable: false,
          hideOnMobile: true,
          className: "max-w-0",
          cell: (row) => <TruncatedWithTooltip text={row.answer || "—"} />,
        },
        {
          id: "jobId",
          header: "Job",
          sortable: false,
          headClassName: "w-[18%]",
          className: "max-w-0 w-[18%]",
          cell: (row) => <JobLink job={jobOf(row)} />,
        },
        {
          id: "words",
          header: "Words",
          sortable: false,
          headClassName: "w-[8%]",
          className: "w-[8%] whitespace-nowrap tabular-nums",
          cell: (row) => answerWordCount(row.answer),
        },
        {
          id: "updatedAt",
          header: "Updated",
          headClassName: "w-[12%]",
          className: "w-[12%] whitespace-nowrap",
          cell: (row) => formatLocaleDate(row.updatedAt),
        },
      ]}
      mobileTitle={(row) => row.question || "Untitled question"}
      mobileSubtitle={(row) => {
        const job = jobOf(row);
        return job ? jobListLabel(job) : "No job linked";
      }}
      dataTest="application-answers-table"
      actions={(row) => (
        <div className="flex items-center justify-end gap-0.5">
          <CopyTextButton
            text={row.answer}
            label="Copy"
            copiedMessage="Answer copied"
            dataTest="answer-row-copy"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-destructive hover:text-destructive size-8"
            onClick={() => handleDelete(row.id)}
            aria-label="Delete question"
            data-test="row-delete-btn"
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      )}
    />
  );
}
