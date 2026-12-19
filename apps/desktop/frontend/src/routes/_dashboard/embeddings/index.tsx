import { createFileRoute } from "@tanstack/react-router";
import { EmbeddingsPage, isEmbeddingsTab, type EmbeddingsTab } from "./-components/EmbeddingsPage";

type EmbeddingsSearch = { tab?: EmbeddingsTab };

/** Models and indexing activity for search by meaning. */
export const Route = createFileRoute("/_dashboard/embeddings/")({
  validateSearch: (search: Record<string, unknown>): EmbeddingsSearch => ({
    tab: isEmbeddingsTab(search.tab) ? search.tab : undefined,
  }),
  component: EmbeddingsRoute,
});

function EmbeddingsRoute() {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <EmbeddingsPage
      tab={tab ?? "models"}
      onTabChange={({ tab: next }) => void navigate({ search: { tab: next }, replace: true })}
    />
  );
}
