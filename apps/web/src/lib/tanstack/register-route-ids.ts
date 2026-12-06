import type { FileRoutesById } from "@/routeTree.gen";

declare module "@repo/libs/tanstack/router/router-types" {
  interface HostRouteTree {
    ids: keyof FileRoutesById;
  }
}
