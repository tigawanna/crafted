import { createFileRoute } from "@tanstack/react-router";
import { HelpPage } from "./-components/HelpPage";

/** Help centre: guides, common jobs and FAQ. Content lives in src/modules/help. */
export const Route = createFileRoute("/_dashboard/help/")({
  component: HelpPage,
});
