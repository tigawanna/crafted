import { getHelpGuide } from "@/modules/help";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { GuidePage } from "../-components/GuidePage";

export const Route = createFileRoute("/_dashboard/help/$slug/")({
  loader: ({ params }) => {
    const guide = getHelpGuide({ slug: params.slug });
    if (!guide) throw notFound();
    return { guide };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { guide } = Route.useLoaderData();
  return <GuidePage guide={guide} />;
}
