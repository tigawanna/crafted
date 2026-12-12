/* Test config: the same path aliases as tsconfig and Storybook, so tests resolve `@/components/*` here. */
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@/components": at("./src"),
      "@/lib/utils": at("./src/lib/utils.ts"),
      "@/hooks/use-mobile": at("./src/hooks/use-mobile.ts"),
      "@repo/libs": at("../libs/src"),
      "@repo/utils": at("../utils/src"),
    },
  },
  test: { include: ["src/**/*.test.{ts,tsx}"] },
});
