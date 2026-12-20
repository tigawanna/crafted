import { RouterErrorComponent } from "@repo/libs/tanstack/router/RouterErrorComponent";
import { RouterNotFoundComponent } from "@repo/libs/tanstack/router/RouterNotFoundComponent";
import { RouterPendingComponent } from "@repo/libs/tanstack/router/RouterPendingComponent";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider, createRouter } from "@tanstack/react-router";
import React from "react";
import ReactDOM from "react-dom/client";
import { routeTree } from "./routeTree.gen";
import "./lib/tanstack/register-route-ids";
import "./styles.css";
// Applies saved appearance before the first render.
import "./lib/appearance/store";
// Save PDF uses the native Save dialog instead of a download into ~/Downloads.
import "./modules/files/native-file-host";

export const queryClient = new QueryClient({
  mutationCache: new MutationCache({
    onSuccess: async (_, __, ___, mutation) => {
      if (Array.isArray(mutation.meta?.invalidates)) {
        // biome-ignore lint/complexity/noForEach: <explanation>
        mutation.meta?.invalidates.forEach((queryKey) => {
          return queryClient.invalidateQueries({
            queryKey,
          });
        });
      }
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 1000 * 10,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
  },
});

const router = createRouter({
  routeTree,
  context: {
    queryClient,
  },
  scrollRestoration: true,
  defaultPreload: "intent",
  defaultPreloadStaleTime: 0,
  defaultPendingComponent: () => <RouterPendingComponent />,
  defaultNotFoundComponent: () => <RouterNotFoundComponent />,
  defaultErrorComponent: ({ error, reset }) => (
    <RouterErrorComponent error={error} resetError={reset} />
  ),
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
function App() {
  //   const { userQuery } = useViewer();
  return (
    <>
      <RouterProvider
        router={router}
        defaultPreload="intent"
        context={{
          //   pb,
          //   viewer: userQuery.data,
          queryClient,
        }}
      />
    </>
  );
}

// Dev-only element picker: hover to highlight, click to copy a unique selector.
// Hotkeys: Ctrl/Cmd+Shift+E (pick one), Ctrl/Cmd+Shift+L (multi-select), Esc to exit.
// import.meta.env.DEV is false in production builds, so Vite drops this block.
if (import.meta.env.DEV) {
  void import("@tigawanna/picker/dev").then(({ installPickerHotkeys }) => {
    installPickerHotkeys();
  });
}

const rootElement = document.getElementById("root")!;
if (!rootElement.innerHTML) {
  const root = ReactDOM.createRoot(rootElement);
  root.render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </React.StrictMode>,
  );
}
