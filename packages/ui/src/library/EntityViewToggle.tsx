import { Button } from "@/components/ui/button";
import type { EntityListView } from "@repo/app-db/query/list-search";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { LayoutGrid, Table } from "lucide-react";

type EntityViewToggleProps = {
  dataTest?: string;
};

/**
 * One-button cards ⇄ table switch, like the theme toggle: it shows the icon
 * of the view a click switches to. State lives in the `view` URL search param
 * (`cards` is the default and stays out of the URL); every list route that
 * declares `view` in its `validateSearch` gets the toggle for free.
 */
export function EntityViewToggle({ dataTest = "entity-view-toggle" }: EntityViewToggleProps) {
  const search = useSearch({ strict: false });
  const navigate = useNavigate();
  const view: EntityListView = search.view === "table" ? "table" : "cards";
  const next: EntityListView = view === "cards" ? "table" : "cards";
  const label = next === "table" ? "Show as table" : "Show as cards";

  function switchView() {
    void navigate({
      to: ".",
      search: (prev: Record<string, unknown>) => ({
        ...prev,
        view: next === "cards" ? undefined : next,
      }),
      replace: true,
    });
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className="size-8"
      aria-label={label}
      title={label}
      data-test={dataTest}
      data-view={view}
      onClick={switchView}
    >
      {next === "table" ? <Table className="size-4" /> : <LayoutGrid className="size-4" />}
    </Button>
  );
}
