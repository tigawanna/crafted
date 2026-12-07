/* Tells shared packages which route ids this host has (`TRouteID`). */
import type { FileRoutesById } from "@/routeTree.gen";

declare module "@repo/libs/tanstack/router/router-types" {
  interface HostRouteTree {
    ids: keyof FileRoutesById;
  }
}
