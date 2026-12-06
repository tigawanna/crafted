# Desktop (Wails)

Run this from the **repo root**, not from `apps/desktop` or `frontend`.

```sh
pnpm desktop:dev
```

That is `turbo run dev --filter=desktop`, which runs `wails3 dev`. It starts the Go app and the Vite frontend together.

Production binary:

```sh
pnpm desktop:build
```

## What not to run

| Command | Why it fails |
| --- | --- |
| `go run .` | Needs `frontend/dist` (embed). Use Wails. |
| `pnpm turbo dev` | Starts **every** package (web, nest, desktop…). |
| `pnpm build` inside `frontend/` | Typechecks before Wails has generated bindings. |
| `wails3 setup` | Machine tooling only. Does not start the app. |

`pnpm build` / `pnpm dev` at the repo root skip desktop on purpose (WebKitGTK).

## First-time

You need `wails3` on PATH (`go install github.com/wailsapp/wails/v3/cmd/wails3@v3.0.0`) and Linux WebKitGTK 4.1 (`libwebkit2gtk-4.1-dev`).

Bindings are generated under `frontend/bindings/` from the Go module path. After changing services, from `apps/desktop`:

```sh
wails3 generate bindings -ts -i -clean=true
```

Then import them as:

```ts
import { GreetService } from "../bindings/github.com/tigawanna/crafted/apps/desktop";
```
