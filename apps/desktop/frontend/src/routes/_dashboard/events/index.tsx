import { eventQueueSearchSchema } from "@repo/app-db/query/list-search";
import { createFileRoute } from "@tanstack/react-router";
import { EventsView } from "./-components/EventsView";

export const Route = createFileRoute("/_dashboard/events/")({
  component: EventsView,
  validateSearch: (search) => eventQueueSearchSchema.parse(search),
});
