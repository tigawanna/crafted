/* Full-screen search sheet: input, collection chips, grouped hits. */
import { APP_WORDMARK } from "@repo/isomorphic/brand";
import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { WhiskersIcon } from "../../icon/WhiskersIcon";
import { cn } from "../../lib/utils";
import { Button } from "../../ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "../../ui/sheet";
import {
  DEFAULT_SEARCH_SELECTED,
  SEARCH_COLLECTIONS,
  type SearchCollectionKey,
} from "./collections";
import type { DashboardSearchProps } from "./DashboardSearch";
import { SearchEmptyState } from "./SearchEmptyState";
import { SearchResults } from "./SearchResults";
import { useLibrarySearch } from "./use-library-search";

export function DashboardSearchSheet({
  query: q,
  onQueryChange,
  extra,
  placeholder = "Search across your library...",
}: DashboardSearchProps) {
  const open = q !== undefined;
  const [query, setQuery] = useState(q ?? "");
  const [selected, setSelected] = useState<SearchCollectionKey[]>(DEFAULT_SEARCH_SELECTED);
  const inputRef = useRef<HTMLInputElement>(null);
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const rows = useLibrarySearch({ terms });

  // Keep the local query in sync with the host's (back/forward navigation).
  useEffect(() => {
    setQuery(q ?? "");
  }, [q]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 50);
    return () => window.clearTimeout(timer);
  }, [open]);

  function close() {
    setQuery("");
    onQueryChange({ query: undefined });
  }

  function toggle(key: SearchCollectionKey) {
    setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

  const results = SEARCH_COLLECTIONS.filter((c) => selected.includes(c.key)).map((config) => ({
    config,
    hits: (rows[config.key] ?? []).map((row) => ({
      id: String(row.id),
      title: config.title(row),
      subtitle: config.subtitle?.(row),
      snippet: config.fields(row).slice(0, 120),
      href: config.href?.(row),
    })),
  }));

  return (
    <Sheet open={open} onOpenChange={(nextOpen) => (nextOpen ? undefined : close())}>
      <SheetContent
        side="top"
        showCloseButton={false}
        className="inset-0 h-full w-full border-none p-0"
      >
        <div className="mx-auto flex h-full w-full max-w-5xl flex-col gap-4 p-6">
          <SheetHeader className="flex flex-row items-center justify-between gap-4 p-0">
            <div className="flex items-center gap-2.5">
              <WhiskersIcon className="size-8 text-primary" />
              <div className="flex flex-col leading-tight">
                <span className="font-serif text-sm tracking-tight">{APP_WORDMARK}</span>
                <SheetTitle className="text-xs font-normal text-muted-foreground">
                  Search
                </SheetTitle>
              </div>
            </div>
            <div className="flex flex-1 items-center gap-2 rounded-2xl border border-base-content/15 bg-primary/10 px-4 py-3 shadow-sm">
              <Search className="size-4 text-muted-foreground" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  onQueryChange({ query: e.target.value });
                }}
                placeholder={placeholder}
                className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                data-test="dashboard-search-input"
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={close}
              aria-label="Close search"
              data-test="dashboard-search-close"
            >
              Done
            </Button>
          </SheetHeader>

          <div className="flex flex-wrap gap-2" data-test="dashboard-search-collections">
            {SEARCH_COLLECTIONS.map((c) => (
              <label
                key={c.key}
                className={cn(
                  "flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors",
                  selected.includes(c.key)
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-base-content/15 text-muted-foreground",
                )}
              >
                <input
                  type="checkbox"
                  checked={selected.includes(c.key)}
                  onChange={() => toggle(c.key)}
                  className="sr-only"
                />
                {c.label}
              </label>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto" data-test="dashboard-search-results">
            {terms.length === 0 ? (
              <SearchEmptyState />
            ) : (
              <div className="flex flex-col gap-4">
                {extra?.({ query, onNavigate: close })}
                <SearchResults results={results} onNavigate={close} />
              </div>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
