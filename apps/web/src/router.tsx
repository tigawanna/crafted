import * as Sentry from "@sentry/tanstackstart-react";
import { createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";

// Import the generated route tree
import "./lib/tanstack/register-route-ids";
import "./data-access-layer/event-sourced/resume/resume-credit-guard";
import { getTanstackQueryContext } from "@repo/libs/tanstack/query/query-provider";
import { RouterNotFoundComponent } from "@repo/libs/tanstack/router/RouterNotFoundComponent";
import { RouterPendingComponent } from "@repo/libs/tanstack/router/RouterPendingComponent";
import { SentryRouterErrorComponent } from "./lib/sentry/error-boundary";
import { startAnalyticsRuntime } from "./modules/analytics/runtime";
import { routeTree } from "./routeTree.gen";

// Create a new router instance
export const getRouter = async () => {
  const tanstackQueryContext = getTanstackQueryContext();
  const router = createRouter({
    routeTree,
    defaultPendingComponent: () => <RouterPendingComponent />,
    defaultNotFoundComponent: () => <RouterNotFoundComponent />,
    defaultErrorComponent: SentryRouterErrorComponent,
    context: {
      ...tanstackQueryContext,
    },
    defaultPreload: "intent",
  });

  setupRouterSsrQueryIntegration({ router, queryClient: tanstackQueryContext.queryClient });

  if (!router.isServer) {
    Sentry.addIntegration(Sentry.tanstackRouterBrowserTracingIntegration(router));
    startAnalyticsRuntime({ router });
  }

  return router;
};
