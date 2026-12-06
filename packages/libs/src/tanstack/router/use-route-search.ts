import { getRouteApi } from "@tanstack/react-router";
import type { TRouteID } from "./router-types";

type RouteSearch = Record<string, unknown>;

type PatchSearch = {
  search: (prev: RouteSearch) => RouteSearch;
  replace?: boolean;
};

/**
 * Search + navigate for a file route id, typed so UI packages can compile
 * without the host's route tree in the program.
 */
export function useRouteSearch({ routeID }: { routeID: TRouteID }) {
  const routeApi = getRouteApi(routeID);
  const search = { ...routeApi.useSearch() } as RouteSearch;
  const rawNavigate = routeApi.useNavigate();

  function navigate(opts: PatchSearch) {
    (rawNavigate as unknown as (next: PatchSearch) => void)(opts);
  }

  return { search, navigate };
}
