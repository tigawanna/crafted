/* Dashboard search: a round trigger plus a full-screen sheet over the library.
   The host owns where the query lives (web and desktop keep it in the `q` search param),
   so this works on any route that passes `query` and `onQueryChange`. */
import { Search } from "lucide-react";
import { Activity, type ReactNode } from "react";
import { DashboardSearchSheet } from "./DashboardSearchSheet";

export type DashboardSearchProps = {
  /** Current query; `undefined` means the sheet is closed, `""` means open and empty. */
  query: string | undefined;
  onQueryChange: (next: { query: string | undefined }) => void;
  /** Host-only results shown above the keyword hits (desktop: search by meaning). */
  extra?: (args: { query: string; onNavigate: () => void }) => ReactNode;
  /** Input placeholder; defaults to keyword-search wording. */
  placeholder?: string;
};

export function DashboardSearch({
  query,
  onQueryChange,
  extra,
  placeholder,
}: DashboardSearchProps) {
  const open = query !== undefined;
  return (
    <>
      <button
        type="button"
        onClick={() => onQueryChange({ query: "" })}
        className="flex size-9 shrink-0 items-center justify-center rounded-full border border-base-content/15 bg-primary/10 text-muted-foreground shadow-sm"
        aria-label="Search across your library"
        data-test="dashboard-search-trigger"
      >
        <Search className="size-6" />
      </button>
      <Activity mode={open ? "visible" : "hidden"} name="dashboard-search">
        <DashboardSearchSheet
          query={query}
          onQueryChange={onQueryChange}
          extra={extra}
          placeholder={placeholder}
        />
      </Activity>
    </>
  );
}
