import { TRouteID } from "@repo/libs/tanstack/router/router-types";
import { useRouteSearch } from "@repo/libs/tanstack/router/use-route-search";
import { useDebouncedCallback } from "@tanstack/react-pacer";
import { useEffect, useState } from "react";

const SEARCH_DEBOUNCE_MS = 400;

/**
 * Debounced URL `q` search for a TanStack Router route id.
 *
 * Keeps a local input value in sync with the committed `q` search param and
 * resets `page` whenever the query commits or clears.
 *
 * @param routeID - File route id (e.g. `"/_backstage/backstage/journal"`).
 */
export function usePageSearchQuery(routeID: TRouteID) {
  const { search: routeSearch, navigate } = useRouteSearch({ routeID });
  const q = routeSearch.q;
  const searchQuery = typeof q === "string" ? q : "";
  const [inputValue, setInputValue] = useState(searchQuery);

  useEffect(() => {
    setInputValue(searchQuery);
  }, [searchQuery]);

  const commitSearch = useDebouncedCallback(
    (value: string) => {
      const trimmed = value.trim();
      navigate({
        search: (prev) => ({
          ...prev,
          q: trimmed.length > 0 ? trimmed : undefined,
          page: undefined,
        }),
        replace: true,
      });
    },
    { wait: SEARCH_DEBOUNCE_MS },
  );

  function onSearchChange(value: string) {
    setInputValue(value);
    commitSearch(value);
  }

  /**
   * Clears the search input and URL `q` immediately (no debounce).
   */
  function clearSearch() {
    setInputValue("");
    navigate({
      search: (prev) => ({
        ...prev,
        q: undefined,
        page: undefined,
      }),
      replace: true,
    });
  }

  const isDebouncing = inputValue.trim() !== searchQuery;

  return { inputValue, onSearchChange, clearSearch, isDebouncing };
}
