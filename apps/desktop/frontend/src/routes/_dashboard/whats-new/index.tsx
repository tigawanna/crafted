import { createFileRoute } from "@tanstack/react-router";
import { WhatsNewPage } from "./-components/WhatsNewPage";

/** Release notes. Content lives in src/modules/changelog/releases.ts. */
export const Route = createFileRoute("/_dashboard/whats-new/")({
  component: WhatsNewPage,
});
