/* Gives each story its own React Query client, for components that run mutations. */
import type { Decorator } from "@storybook/react-vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ComponentType } from "react";

function QueryClientStory({ Story }: { Story: ComponentType }) {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <Story />
    </QueryClientProvider>
  );
}

export const withQueryClient: Decorator = (Story) => <QueryClientStory Story={Story} />;
