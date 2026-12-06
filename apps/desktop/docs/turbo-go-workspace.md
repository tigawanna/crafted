# Wails + Go in a Turbo monorepo

How to wire a Wails v3 app so Turbo treats the Go module as a package. This is the same pattern as this repo and assets-toolbox.

Turbo 2.11+ is required (`experimentalGoWorkspaces` and `experimentalTaskCommand`).

## 1. Scaffold the app

Do **not** use `wails3 setup` for this. That only installs machine tooling.

```sh
wails3 init -n cravfted -d apps/desktop -t react

Use a real product name (`-n`), not `.`. An empty name makes `wails3 dev` fail with `name is required`.
```

Give `go.mod` a real module path (not `changeme`):

```
module github.com/you/repo/apps/desktop
```

## 2. Root Go workspace

Create `go.work` at the repo root:

```
go 1.26.0

use ./apps/desktop
```

Add more `use` lines if you have other Go modules.

Turbo then exposes:

| Package        | What it is                               |
| -------------- | ---------------------------------------- |
| `desktop`      | The Go module (directory name)           |
| `go-workspace` | Synthetic package for the `go.work` root |

Confirm with `pnpm exec turbo ls`.

## 3. pnpm: frontend only

Do **not** put a `package.json` on `apps/desktop`. Let Turbo own that directory as Go.

Put the Vite app in the pnpm workspace:

```yaml
packages:
  - apps/*
  - apps/desktop/frontend
```

Name the frontend package (example: `@repo/desktop`) and add `check-types`:

```json
{
  "name": "@repo/desktop",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build --mode production",
    "check-types": "tsc --noEmit"
  }
}
```

## 4. Root `turbo.json`

```json
{
  "futureFlags": {
    "experimentalGoWorkspaces": true,
    "experimentalTaskCommand": true
  },
  "globalEnv": ["PKG_CONFIG_PATH", "LD_LIBRARY_PATH"],
  "globalPassThroughEnv": [
    "DISPLAY",
    "WAYLAND_DISPLAY",
    "XDG_RUNTIME_DIR",
    "DBUS_SESSION_BUS_ADDRESS",
    "WAILS_VITE_PORT"
  ]
}
```

`experimentalTaskCommand` is what lets a package `turbo.json` set `"command": ["wails3", "dev"]`.

## 5. `apps/desktop/turbo.json`

```json
{
  "extends": ["//"],
  "tasks": {
    "build": {
      "dependsOn": ["@repo/desktop#build"],
      "command": ["wails3", "build"],
      "outputs": ["build/bin/**", "frontend/dist/**"]
    },
    "dev": {
      "cache": false,
      "persistent": true,
      "command": ["wails3", "dev"]
    },
    "test": {
      "dependsOn": ["@repo/desktop#build", "@repo/desktop#check-types"],
      "command": ["go", "test", "-tags=gtk3", "./..."]
    },
    "lint": {
      "dependsOn": ["@repo/desktop#build", "@repo/desktop#check-types"],
      "command": ["go", "vet", "-tags=gtk3", "./..."]
    }
  }
}
```

Swap `@repo/desktop` for your frontend package name. Linux Wails builds need the `gtk3` tags.

## 6. Keep default Turbo scripts off native GUI

Root `package.json`:

```json
{
  "scripts": {
    "build": "turbo run build --filter=!desktop --filter=!@repo/desktop --filter=!go-workspace",
    "dev": "turbo run dev --filter=!desktop --filter=!@repo/desktop --filter=!go-workspace",
    "test": "turbo run test --filter=!desktop --filter=!@repo/desktop --filter=!go-workspace",
    "check-types": "turbo run check-types --filter=!desktop --filter=!go-workspace",
    "desktop:dev": "turbo run dev --filter=desktop",
    "desktop:build": "turbo run build --filter=desktop"
  }
}
```

That way CI `pnpm build` does not need WebKitGTK.

```sh
pnpm desktop:dev
pnpm desktop:build
pnpm exec turbo run test --filter=desktop
```

## Checklist

- [ ] `wails3 init` (not `setup`) into `apps/desktop`
- [ ] Root `go.work` with `use ./apps/desktop`
- [ ] Frontend is a pnpm package; Go root is not
- [ ] Root Turbo flags: `experimentalGoWorkspaces`, `experimentalTaskCommand`
- [ ] `apps/desktop/turbo.json` with `command` arrays
- [ ] Default scripts exclude `desktop`, the frontend name, and `go-workspace`
