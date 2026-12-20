# Web app (`apps/web`)

TanStack Start app: landing page, dashboard, résumé editor, local event-sourced
database (OPFS SQLite) and managed sync to Nest.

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

## Nest API client

The web app's Nest client is generated with Kubb from the live OpenAPI document.
Start Nest (`pnpm --dir apps/nest dev`), then run:

```bash
pnpm --dir apps/web gen:api
pnpm --dir apps/web gen:api:check
```

Nest's Swagger/OpenAPI document is the API contract. `kubb.config.ts` derives
the web-only types and Fetch client into `src/services/nest/generated/`; there
is no hand-maintained interface package. Set `NEST_OPENAPI_URL` to generate from
another Nest origin. `VITE_NEST_API_URL` is the public Nest/Gateway origin. The
generated product client uses `${origin}/api` and sends a fresh Firebase ID token
with `credentials: "omit"`; there are no auth cookies or SSR token fallback.

Viewer/auth, GitHub search/list, public-résumé snapshots, credits and waitlist,
admin tables/events/library actions, event-log maintenance, and managed sync all
use Nest. Legacy remote-library reads are migrated through the same Swagger →
Kubb path as their controllers land.

## Styling

This project uses [Tailwind CSS](https://tailwindcss.com/) for styling.

## Auth and database ownership

Nest owns Firebase identity mapping, Postgres access, authorization, and API
secrets. Configure `apps/nest/.env` from `apps/nest/.env.example`; the web app
uses `services/auth/firebase` and the generated product client. Web must not
create a server-side Drizzle/Pool client.

Apply Postgres migrations from the repository root:

```bash
pnpm --dir apps/nest db:migrate:postgres
```

Browser OPFS/local event-sourced databases remain client-side and are not server
persistence.

## Where code goes

File placement, routes, React Query, forms and lists follow the repo skills:
`tanstack-src-layout`, `web-ui` and `paginated-list-pattern`
(`.agents/skills/`). Shared dashboard UI lives in `packages/ui`, the local
database contract in `packages/app-db`, and the AI loop in `packages/ai-chat`.
Product direction: [docs/web/direction.md](../../docs/web/direction.md).
