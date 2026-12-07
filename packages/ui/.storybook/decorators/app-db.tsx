/* Story helpers: open a memory AppDb in a loader, then provide it like a host would. */
import type { Decorator, Loader } from "@storybook/react-vite";
import type { AppDb } from "@repo/app-db/collections/types";
import { createMemoryAppDb, type MemorySeed } from "@repo/app-db/memory/create-memory-app-db";
import { AppDbProvider } from "@repo/app-db/react";

/** Opens a fresh memory DB per story render, seeded with `seed`. */
export function appDbLoader({ seed }: { seed?: MemorySeed } = {}): Loader {
  return async () => ({ appDb: await createMemoryAppDb({ seed, clientId: "storybook" }) });
}

function isAppDb(value: unknown): value is AppDb {
  return typeof value === "object" && value !== null && "collections" in value;
}

/** Wraps the story in `AppDbProvider` using the DB from {@link appDbLoader}. */
export const withAppDb: Decorator = (Story, context) => {
  const db: unknown = context.loaded.appDb;
  if (!isAppDb(db)) {
    throw new Error("withAppDb needs appDbLoader() in the story's loaders");
  }
  return (
    <AppDbProvider db={db}>
      <Story />
    </AppDbProvider>
  );
};
