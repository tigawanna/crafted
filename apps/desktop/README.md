# Desktop (Wails)

Run from the **repo root**.

Browser-only UI (no Go, no WebKit). Same idea as assets-toolbox `vp dev` on the frontend: iterate in Chrome, native calls no-op until Wails is running.

```sh
pnpm desktop:ui
```

Opens Vite at `http://127.0.0.1:6274`. Native calls and events are ignored when Go is not listening.

Full desktop (Go + WebView):

```sh
pnpm desktop:dev
```

That is `cd apps/desktop && wails3 task dev` (Go, the Vite frontend on port 6274, and the WebView).

Production binary:

```sh
pnpm desktop:build
```

## What not to run

| Command                                                                 | Why it fails                                                               |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `go run .`                                                              | Needs `frontend/dist` (embed). Use Wails.                                  |
| `pnpm turbo dev`                                                        | Starts **every** package (web, nest, desktop…).                            |
| `pnpm dev` inside `frontend/` with a leftover `node_modules` from `npm` | Broken Rolldown native bindings. Use `pnpm desktop:ui` from the repo root. |
| `pnpm build` inside `frontend/`                                         | Typechecks before Wails has generated bindings.                            |
| `wails3 setup`                                                          | Machine tooling only. Does not start the app.                              |

`pnpm build` / `pnpm dev` at the repo root skip desktop on purpose (WebKitGTK).

## First-time

You need `wails3` on PATH (`go install github.com/wailsapp/wails/v3/cmd/wails3@v3.0.0`) and Linux WebKitGTK 4.1 (`libwebkit2gtk-4.1-dev`).

Bindings are generated under `frontend/bindings/` from the Go module path. After changing an exported method on a bound service, from `apps/desktop`, then commit `frontend/bindings`:

```sh
wails3 task common:generate:bindings
```

After changing the Drizzle schema in `packages/db`, regenerate the store's tables, Go row structs and row JSON Schemas:

```sh
wails3 task generate:schema
```

Go code lives under `internal/` (`auth`, `store`, `embeddings`, `mcpserver`, `telemetry`, `updater`, `applog`, …); `main.go` keeps the Wails setup and `headless_mcp.go` the `cravfted mcp` entry. How the pieces fit: [docs/desktop.md](../../docs/desktop.md). Installing and releasing: [docs/install.md](docs/install.md). Import a service's bindings as:

```ts
import * as AuthService from "../bindings/github.com/tigawanna/crafted/apps/desktop/internal/auth/service";
```
