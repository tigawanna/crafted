import { createFileRoute } from "@tanstack/react-router";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { ContactList } from "@/components/library/contacts/ContactList";
import { ImportFromLegacyButton } from "../-components/ImportFromLegacyButton";

export const Route = createFileRoute("/_dashboard/contacts/")({
  component: RouteComponent,
  ssr: false,
  validateSearch: (search) => resumeFilteredListSearchSchema.parse(search),
  head: () => ({
    meta: [{ title: "Contacts", description: "Contact details in your local library." }],
  }),
});

function RouteComponent() {
  return <ContactList extraActions={<ImportFromLegacyButton importer="contacts" />} />;
}
