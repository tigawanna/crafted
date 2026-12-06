import type { RegisteredRouter } from "@tanstack/react-router";

export type AppRouter = RegisteredRouter;

export type RoutesByPath = RegisteredRouter["routesByPath"];

export type ValidRoutes = RoutesByPath[keyof RoutesByPath] extends { fullPath: infer P }
  ? P
  : never;

export type SearchParamsForRoute<T extends ValidRoutes> = T extends keyof RoutesByPath
  ? RoutesByPath[T] extends { types: { searchSchema: infer S } }
    ? S
    : never
  : never;

export type SearchParamKeysForRoute<T extends ValidRoutes> = keyof SearchParamsForRoute<T>;

export type SearchParamValue<
  TRoute extends ValidRoutes,
  TKey extends SearchParamKeysForRoute<TRoute>,
> = SearchParamsForRoute<TRoute>[TKey];

/**
 * Hosts merge this so `TRouteID` is the app's file route ids.
 *
 * @example
 * declare module "@repo/libs/tanstack/router/router-types" {
 *   interface HostRouteTree {
 *     ids: keyof FileRoutesById;
 *   }
 * }
 */
export interface HostRouteTree {}

export type TRouteID = HostRouteTree extends { ids: infer I } ? I : string;
