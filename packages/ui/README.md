Shared React UI consumed as TypeScript source by `apps/web` and `apps/desktop`.

Intra-package imports are relative, or the package paths `@/lib/utils` and `@/hooks/use-mobile`. Shared helpers are `@repo/utils`. TanStack wrappers are `@repo/libs/tanstack/...`. Remaining host modules use `@/web/` (`@/web/data-access-layer`, `@/web/utils/system`, …). Isolated typecheck still maps leftover `@/` to `apps/web/src` so host files that have not been rewritten keep compiling. Each app maps `@/components` here, `@/web` to web `src/` (until remaining shareable host modules become packages), and `@` to its own `src/`.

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

Stories live in `stories/` (not under `src/ui/`). `@/` is this package; `@/web` is `apps/web/src`. Domain screens that need viewer, sync, or a real router still need those host modules. Shareable host code should move into packages so other UI hosts do not depend on web.

```bash
pnpm storybook
```

Runs on http://localhost:6006. Use the toolbar to switch light/dark (`data-theme`).
