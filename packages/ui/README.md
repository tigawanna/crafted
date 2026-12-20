Shared React UI consumed as TypeScript source by `apps/web` and `apps/desktop`.

Intra-package imports are relative, or the package paths `@/lib/utils` and `@/hooks/use-mobile`. Shared helpers are `@repo/utils`. TanStack wrappers are `@repo/libs/tanstack/...`. Data comes from `useAppDb()` (`@repo/app-db`), never from a host. Nothing here imports `@/web/*`: `pnpm lint` runs `scripts/check-package-boundaries.mjs`, which fails on it. Host-specific pieces (publishing, sign-in links) come in through props or slots. Each app maps `@/components` here and `@` to its own `src/`.

Call sites keep `import { Button } from "@/components/ui/button"`. Direct package imports also work: `import { Button } from "@repo/ui/ui/button"`.

Each app loads the shared theme with:

```ts
import "@repo/ui/styles.css";
```

DaisyUI light/dark tokens, component utilities, and view-transition CSS live in `src/styles/`. Web keeps the landing dark-border restore in `apps/web/src/styles.css`.

## shadcn

Run adds from this package so codegen lands in `src/ui/` and does not mix with stories:

```bash
pnpm ui:add button
# or
pnpm --filter @repo/ui ui:add button
```

`components.json` and `src/lib/utils.ts` live here.

## Storybook

Stories live in `stories/` (not under `src/ui/`). `@/` is this package. Stories get a fresh in-memory database from `appDbLoader({ seed })` plus the `withAppDb` decorator (`.storybook/decorators/app-db.tsx`).

```bash
pnpm storybook
```

Runs on http://localhost:6006. Use the toolbar to switch light/dark (`data-theme`).
