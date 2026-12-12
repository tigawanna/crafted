import { createFileRoute } from "@tanstack/react-router";
import { FeedbackPage } from "./-components/FeedbackPage";

export const Route = createFileRoute("/_dashboard/feedback/")({
  component: FeedbackPage,
});
