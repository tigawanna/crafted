import { ContactList } from "@/components/library/contacts/ContactList";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/contacts/")({
  component: ContactList,
  validateSearch: (search) => resumeFilteredListSearchSchema.parse(search),
});
