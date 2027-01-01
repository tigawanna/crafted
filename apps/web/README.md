# Web app (`apps/web`)

TanStack Start app: landing page, dashboard, résumé editor, local event-sourced
database (OPFS SQLite) and managed sync to our server.

# Getting Started

To run this application:

```bash
pnpm install
pnpm dev
```

# Building For Production

`pnpm dev` is `vp dev --port 3040`. `pnpm build` is `vp build`, which writes the static Hosting output to `.output/public` (landing, legal pages and the SPA shell). Library packages use the same two commands.

```bash
pnpm build
```

## Testing

This project uses [Vitest](https://vitest.dev/) for testing. You can run the tests with:

```bash
pnpm test
```

## API client

The client in `src/services/nest/generated/` is generated with Kubb from
`apps/go-api/api/openapi.yaml`, the description of the API. No server needs to run:

```bash
pnpm --dir apps/web gen:api
pnpm --dir apps/web gen:api:check
```

There is no hand-maintained interface package. `VITE_NEST_API_URL` is the public
address of the API (the Gateway in production). The client uses `${origin}/api`
and sends a fresh Firebase ID token with `credentials: "omit"`; there are no auth
cookies or SSR token fallback. The folder and the variable keep the name of the
old Nest server.

GitHub is the exception: Repositories calls `api.github.com` from the page with
the user's own token (`src/services/github/`), which never reaches our server.

## Styling

This project uses [Tailwind CSS](https://tailwindcss.com/) for styling.

## Auth and database ownership

The Go server owns Firebase identity mapping, Postgres access, authorization, and API
secrets. Configure `apps/go-api/.env` from `apps/go-api/.env.example`; the web app
uses `services/auth/firebase` and the generated product client. Web must not
create a server-side Drizzle/Pool client.

Apply Postgres migrations from the repository root:

```bash
pnpm --filter @repo/db db:migrate:postgres
```

Browser OPFS/local event-sourced databases remain client-side and are not server
persistence.

## Where code goes

File placement, routes, React Query, forms and lists follow the repo skills:
`tanstack-src-layout`, `web-ui` and `paginated-list-pattern`
(`.agents/skills/`). Shared dashboard UI lives in `packages/ui`, the local
database contract in `packages/app-db`, and the AI loop in `packages/ai-chat`.
Product direction: [docs/web/direction.md](../../docs/web/direction.md).
