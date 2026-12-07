/* Mounts a story inside a memory router at a host-style path, so route-bound components work. */
import type { Decorator } from "@storybook/react-vite";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { useState, type ComponentType } from "react";

type RouterStoryOptions = {
  /** Path under the `_dashboard` layout, e.g. `notes/` gives id `/_dashboard/notes/`. */
  path: string;
  /** URL the story opens at, e.g. `/notes`. A story can override it with `parameters.routerUrl`. */
  initialUrl: string;
};

function createStoryRouter({
  path,
  initialUrl,
  Story,
}: RouterStoryOptions & { Story: ComponentType }) {
  const root = createRootRoute({ component: Outlet });
  const dashboard = createRoute({
    getParentRoute: () => root,
    id: "_dashboard",
    component: Outlet,
  });
  const page = createRoute({ getParentRoute: () => dashboard, path, component: () => <Story /> });
  return createRouter({
    routeTree: root.addChildren([dashboard.addChildren([page])]),
    history: createMemoryHistory({ initialEntries: [initialUrl] }),
  });
}

/** Story decorator: `decorators: [withDashboardRoute({ path: "notes/", initialUrl: "/notes" })]`. */
export function withDashboardRoute(options: RouterStoryOptions): Decorator {
  function RouterStory({ Story, initialUrl }: { Story: ComponentType; initialUrl: string }) {
    const [router] = useState(() => createStoryRouter({ path: options.path, initialUrl, Story }));
    return <RouterProvider router={router} />;
  }
  return (Story, context) => {
    const override: unknown = context.parameters.routerUrl;
    const initialUrl = typeof override === "string" ? override : options.initialUrl;
    return <RouterStory key={initialUrl} Story={Story} initialUrl={initialUrl} />;
  };
}
