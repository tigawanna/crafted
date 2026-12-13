import { Button } from "../ui/button";
import {
  applicationAnswersText,
  insertApplicationAnswer,
} from "@repo/app-db/rows/application-answer-rows";
import { useAppDb, useAppDbUserId } from "@repo/app-db/react";
import { createSortableColumns } from "@repo/libs/tanstack/db/sortable-columns";
import { RouterPendingComponent } from "@repo/libs/tanstack/router/RouterPendingComponent";
import { unwrapUnknownError } from "@repo/utils/errors";
import { getRouteApi } from "@tanstack/react-router";
import { MessageSquareText, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { CopyTextButton } from "../custom-ui/CopyTextButton";
import { EntityViewToggle } from "../library/EntityViewToggle";
import { EventSourcedListScaffold } from "../library/EventSourcedListScaffold";
import { EventSourcedSortToolbar } from "../library/EventSourcedSortToolbar";
import { LibraryEmpty } from "../library/LibraryEmpty";
import { useResumeFilter } from "../library/resume-filter/use-resume-filter";
import { usePersistedListTablePrefs } from "../library/use-persisted-list-table-prefs";
import { AddQuestionsDialog } from "./AddQuestionsDialog";
import { AnswerCards } from "./list/AnswerCards";
import { AnswerTable } from "./list/AnswerTable";
import { JobFilterBadge } from "./list/JobFilterBadge";
import { answerDefaultSort, useAnswerPage } from "./list/use-answer-page";

/** Hosts mount this list at the same path, so the route id resolves in web and desktop. */
const Route = getRouteApi("/_dashboard/application-answers/");

const ROUTE_ID = "/_dashboard/application-answers/" as const;
const TITLE = "Application answers";
const DESCRIPTION =
  "Questions from job application forms and your answers. The résumé assistant reuses these stories next time.";

/**
 * Same pattern as every library list: paginated, searchable, sortable, cards
 * or table. "By job" is the `jobId` filter (job names link to it), which also
 * switches the default sort to the form's own order.
 */
export function ApplicationAnswerList() {
  const db = useAppDb();
  const viewerId = useAppDbUserId();
  const search = Route.useSearch();
  const { page = 1, q = "", jobId, sortBy, sortDirection } = search;
  const view = search.view === "table" ? "table" : "cards";
  const resumeFilter = useResumeFilter(ROUTE_ID);
  usePersistedListTablePrefs(db, "application-answers", search);
  const [addOpen, setAddOpen] = useState(false);

  const answers = useAnswerPage({ q, page, jobId, sortBy, sortDirection, resumeFilter });
  const fallback = answerDefaultSort({ jobId });
  const filterJob = jobId ? answers.jobById.get(jobId) : undefined;

  function addBlankQuestion() {
    try {
      insertApplicationAnswer(db, viewerId ?? undefined, { jobId: jobId ?? null, question: "" });
    } catch (err: unknown) {
      toast.error("Failed to add question", { description: unwrapUnknownError(err).message });
    }
  }

  const actions = (
    <>
      {jobId && answers.jobRows.length > 0 ? (
        <CopyTextButton
          text={applicationAnswersText(answers.jobRows)}
          label="Copy all"
          copiedMessage="Questions and answers copied"
          dataTest="answers-job-copy"
        />
      ) : null}
      {jobId ? (
        <Button variant="outline" size="sm" onClick={addBlankQuestion} data-test="answers-job-add">
          <Plus className="size-4" /> Question
        </Button>
      ) : null}
      <Button
        variant="outline"
        size="sm"
        onClick={() => setAddOpen(true)}
        data-test="add-questions-btn"
      >
        <Plus className="mr-1 size-4" /> Add questions
      </Button>
    </>
  );

  const filters = (
    <>
      {jobId ? <JobFilterBadge job={filterJob} /> : null}
      <EventSourcedSortToolbar
        collection={db.collections.applicationAnswer}
        sortableColumns={createSortableColumns(db.collections.applicationAnswer, [
          { value: "updatedAt", label: "Updated" },
          { value: "createdAt", label: "Created" },
          { value: "question", label: "Question" },
          { value: "sortOrder", label: "Form order" },
        ])}
        defaultSortBy={fallback.sortBy}
        defaultSortDirection={fallback.direction}
      />
      <EntityViewToggle dataTest="application-answers-view-toggle" />
    </>
  );

  const scaffold = (children: ReactNode, totalPages = 0) => (
    <EventSourcedListScaffold
      routeID={ROUTE_ID}
      resumeFilter
      title={TITLE}
      description={DESCRIPTION}
      searchPlaceholder="Search questions and answers…"
      totalPages={totalPages}
      actions={actions}
      filters={filters}
      dataTest="application-answers-page"
    >
      {children}
      <AddQuestionsDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        defaultJobId={
          jobId ?? (resumeFilter.jobIds.length === 1 ? resumeFilter.jobIds[0] : null) ?? null
        }
      />
    </EventSourcedListScaffold>
  );

  if (answers.isLoading) return scaffold(<RouterPendingComponent />);

  if (answers.rows.length === 0) {
    return scaffold(
      <LibraryEmpty
        icon={MessageSquareText}
        title="No application answers yet"
        description="Paste an application's questions into the résumé assistant (try /answer-questions) for starting points, or add them here."
        actionLabel="Add questions"
        onAction={() => setAddOpen(true)}
        hasSearch={answers.hasSearch}
        onClearSearch={resumeFilter.clearAll}
        dataTest="application-answers-empty"
      />,
    );
  }

  return scaffold(
    view === "cards" ? (
      <AnswerCards
        rows={answers.rows}
        jobById={answers.jobById}
        showJob={!jobId}
        numberFrom={answers.formOrder ? answers.offset + 1 : null}
      />
    ) : (
      <AnswerTable
        rows={answers.rows}
        jobById={answers.jobById}
        defaultSortBy={fallback.sortBy}
        defaultSortDirection={fallback.direction}
      />
    ),
    answers.totalPages,
  );
}
