import { ApplicationAnswerList } from "@/components/application-answers/ApplicationAnswerList";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

/** Same path and search as web, so the AI tool cards' links land here. */
const searchSchema = resumeFilteredListSearchSchema.extend({
  /** Only the answers for this job's application. */
  jobId: z.string().optional(),
});

export const Route = createFileRoute("/_dashboard/application-answers/")({
  component: ApplicationAnswerList,
  validateSearch: (search) => searchSchema.parse(search),
});
