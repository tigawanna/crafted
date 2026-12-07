import { NoteList } from "@/components/library/notes/NoteList";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/notes/")({
  component: NoteList,
  validateSearch: (search) => resumeFilteredListSearchSchema.parse(search),
});
