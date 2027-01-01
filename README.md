# CraVfted

Résumé as typed JSON. Tweak it with any LLM, edit it by hand. Export a clean PDF, same result every time. Store sections individually so you can reuse and remix them later, reassemble everything back into a polished PDF whenever you need.

[![The Prompt tab opening a résumé's tailoring prompt in Claude, and the JSON diff that comes back](marketing/remotion-promo/media/preview.gif)](marketing/remotion-promo/media/cravfted-promo.mp4)

[Watch the 60-second walkthrough](marketing/remotion-promo/media/cravfted-promo.mp4) (MP4, no sound). The video is a Remotion project in [`marketing/remotion-promo/`](marketing/remotion-promo/), built from screenshots of the app with a fictional résumé.

> **Runtime status:** web (Firebase Hosting) and the Go API (Cloud Run behind API
> Gateway, deployed with Alchemy from `infra/gcp`) run in production on Firebase
> Auth; only `main` deploys. The desktop app ships from GitHub Releases. What to
> do next is in [docs/next-steps.md](docs/next-steps.md). Documents under
> `docs/do-not-reference/` are archived and not authoritative.

---

## What is this?

The usual résumé workflow sucks. You tailor it for a job, paste it into Google Docs or Word, spend an hour making the formatting look right, and six months later you need a different version and can't remember what changed. Or you ask an LLM to rewrite it, get back a pile of text, and do the whole formatting dance over again.

This keeps your résumé as JSON — structured sections you own entirely. You can feed the whole thing (or just the parts you want) into any LLM alongside a job description and get back revised JSON that fits the same schema. You can edit it in the app, by hand in a text editor, wherever. When you export, it's the same PDF layout every time because the layout is code, not a document.

The real win is that sections stay separate. Your experience section is its own block, your skills are their own block. You can shuffle them around, copy them between versions, or build a totally different resume from the same source data. Export whatever you need whenever you need it.

No vendor lock-in, no waiting for some background service, no proprietary format. Just JSON and React components that turn it into a PDF.

---

![json tab](marketing/cravfted-promo/assets/screens/json-tab.png)

![Ai chatbot tab](marketing/cravfted-promo/assets/screens/ai-tab.png)

## What's in the app

- **Résumé builder** — sections (experience, education, skills, certifications, projects, talks, volunteering, languages, links) stored as individual records and assembled into a typed JSON document.
- **PDF export** — client-side rendering with `@react-pdf/renderer`; the layout is code, so exports are deterministic.
- **AI assistant** — job-fit analysis, summary rewrites, tailored drafts, running in the page with your own OpenRouter key (see [AI Assistant](#ai-assistant)).
- **Job tracking** — save job postings, rank résumés and library sections against them by keyword coverage.
- **Cover letters & application answers** — first-class sections with their own AI tools.
- **Public résumés** — share a read-only view at `/r/{publicId}`.
- **GitHub integration** — pull your repos in as source material for projects.
- **Desktop app** — the same dashboard in a Wails shell with a local SQLite library, search by meaning on device, and an MCP server for outside agents ([docs/desktop.md](docs/desktop.md)).

## Stack

| Layer         | Choice                                                                   |
| ------------- | ------------------------------------------------------------------------ |
| Monorepo      | pnpm workspaces + Turbo                                                  |
| App framework | TanStack Start (SSR-capable React 19 + compiler)                         |
| Routing       | TanStack Router (file-based)                                             |
| Data fetching | TanStack Query + TanStack DB (local collections)                         |
| API           | Go (`apps/go-api`) for sync, sign-in handoff, admin, credits             |
| Database      | Drizzle ORM on Postgres: native local dev, PGBoxDB disposable tests      |
| Auth          | Firebase Auth with bearer JWTs; Postgres owns application authorization  |
| AI            | TanStack AI + OpenRouter (BYO key), run in the page (`packages/ai-chat`) |
| PDF           | `@react-pdf/renderer`                                                    |
| Styling       | Tailwind CSS v4 + DaisyUI tokens + shadcn/ui                             |
| Testing       | Vitest (unit) + Playwright (e2e)                                         |
| Desktop       | Go + Wails v3, liustack SQLite, `event-sourced-go` (`apps/desktop`)      |
| Tooling       | Vite+ (`vp` CLI); Alchemy for production GCP (`infra/gcp`)               |

## Repo layout

| Path                              | Role                                                            |
| --------------------------------- | --------------------------------------------------------------- |
| `apps/web`                        | TanStack Start app: UI, routes, local collections, PDF pipeline |
| `apps/go-api`                     | The API (Go): sync, admin, credits, desktop sign-in handoff     |
| `apps/nest`                       | The old API, unused; removed soon ([plan](docs/nest-to-go.md))  |
| `apps/desktop`                    | Wails desktop app (Go) and its React frontend                   |
| `infra/gcp`                       | **Production GCP** (Alchemy: Cloud Run, API Gateway, jobs)      |
| `dev/admin-cli`                   | Laptop admin CLI: Firebase lookup + event-log import            |
| `infra/experimental-gcp-pulumi`   | Experiment: Pulumi sketch of the GCP topology                   |
| `infra/experimental-aws-cdk`      | Experiment: CDK sketch (unused)                                 |
| `packages/db`                     | Drizzle schemas (Postgres, SQLite, desktop tables), migrations  |
| `packages/event-log`              | Server event-log compaction, checkpoints, locks                 |
| `packages/isomorphic`             | Pure logic shared by web and desktop (tools, schemas)           |
| `packages/app-db`                 | Local database contract shared by web, desktop and Storybook    |
| `packages/ai-chat`                | AI agent loop, client tools, chat persistence (browser-safe)    |
| `packages/ui`                     | Shared React components (dashboard, editor, AI UI)              |
| `packages/libs`, `packages/utils` | TanStack wrappers; standalone helpers                           |
| `packages/typescript-config`      | Shared tsconfig presets                                         |

Data flow: the browser (or the desktop's Go store) keeps sections in local collections and syncs events to the Go server, which owns authorization, the server event log, admin, credits and public résumés. The AI assistants run in the page and call OpenRouter directly; they read and write the local collections, so their edits sync like any other.

## Getting started

```bash
pnpm install
cp apps/go-api/.env.example apps/go-api/.env   # then fill it in
sh apps/go-api/scripts/dev.sh                # API on :5040, needs Go
pnpm --filter web dev                      # web on :3040
```

### Local databases — read this before running tests

There are three distinct database modes. Do not mix them up.

**1. Persistent dev database (native Postgres, never Docker).**
The local Postgres server on `:5432` has a `dennis` role and an
`agentic_json_resume_nest` database. `apps/go-api/.env` points at it over
TCP with a local-only dummy credential; nothing here is shipped to production.
Check it and apply migrations with:

```bash
psql "$(grep '^POSTGRES_URL=' apps/go-api/.env | cut -d= -f2-)" -c 'select 1'
POSTGRES_URL="$(grep '^POSTGRES_URL=' apps/go-api/.env | cut -d= -f2-)" \
  pnpm --filter @repo/db db:migrate:postgres
```

**2. Disposable test databases (PGBoxDB, never Docker).**
PGBoxDB is installed as a root dev dependency and its agent skill lives at
`.agents/skills/pgboxdb`. Start the runtime once:

```bash
pnpm exec pgboxdb run                  # picks/keeps its own port; use PGBOXDB_PORT=55430 on a fresh home
```

There is only **one** database env var: `POSTGRES_URL`. The server test script
always overrides it with a PGBoxDB URL, so tests never write to the native dev
database. Plain `go test` has no DB URL and skips the tests that need one instead of
silently falling back to your dev data.

Server tests use the script; browser E2E provisions its database directly from
`pgboxdb run --json`. Neither prints or commits the URL:

```bash
sh apps/go-api/scripts/test-e2e.sh       # all server tests on PGBoxDB, no Docker
pnpm test:e2e                           # browser journeys, also PGBoxDB
```

Tests create and drop their own databases inside PGBoxDB. The native
`agentic_json_resume_nest` database is only used by the dev server and
migrations. Full env details are in [`.agents/skills/testing/SKILL.md`](.agents/skills/testing/SKILL.md).

**3. Docker is only the final shipping gate.**
Do not start Docker for routine tests or migrations. Build the server image (the
one Cloud Run runs) and smoke-test it only when validating the deployable
artifact. The web app ships as static Firebase Hosting files, not an image.

```bash
docker build -t cravfted-server:test apps/go-api
```

See [Deployment](docs/deployment.md) for the deploy runbook.

### Agent directive

When a task needs a database, use the installed PGBoxDB skill
(`.agents/skills/pgboxdb`) and the `pgboxdb` CLI for anything disposable. Use
the native Postgres only for the persistent dev database. Never start Docker
for tests, migrations, or local development. Do not read `~/.pgboxdb/config.json`
to discover PGBoxDB credentials — use `pgboxdb --json status` or
`pgboxdb --json url` instead. The native dev credential in `.env.example` is a
local-only dummy and is the one exception. Never import data from a
remote/sensitive database without explicit approval; schema-only is the
default.

## Scripts

| Command                              | What it does                                                 |
| ------------------------------------ | ------------------------------------------------------------ |
| `pnpm dev`                           | Turbo dev across workspaces                                  |
| `pnpm build`                         | Build all packages and apps                                  |
| `pnpm lint`                          | `vp lint` (deny warnings)                                    |
| `pnpm format`                        | Formats files in place; use `vp fmt --check` to inspect only |
| `pnpm test`                          | Vitest unit tests                                            |
| `pnpm test:e2e`                      | Playwright e2e on PGBoxDB                                    |
| `sh apps/go-api/scripts/test-e2e.sh` | Go server tests on disposable PGBoxDB                        |
| `pnpm check-types`                   | Typecheck all packages                                       |
| `pnpm quality`                       | Lint + mutating format; not a read-only check                |

Use **`vp`** from the repo root for per-task lint/format/test (e.g. `vp check`).

## AI Assistant

The resume workbench has a built-in AI assistant that can analyze job fit, rewrite summaries, and plan tailored drafts.

**No server-side API keys are stored.** You bring your own key:

1. Open Settings → AI (or the model button in any assistant).
2. Paste your [OpenRouter API key](https://openrouter.ai/keys) and pick a model.
3. The key is kept in the local `settings` row on this device and never syncs.
   The agent loop runs in the page and calls OpenRouter directly; the key never
   passes through this app's servers.

See `packages/ai-chat/README.md` for the AI implementation map.

## Docs

- [`docs/README.md`](docs/README.md) — active knowledgebase index.
- [`docs/next-steps.md`](docs/next-steps.md) — the one plan: what to do next.
- [`docs/architecture.md`](docs/architecture.md) — runtime and repository architecture.
- [`.agents/skills/testing/SKILL.md`](.agents/skills/testing/SKILL.md) — test commands, PGBoxDB, and environment rules.
- [`.agents/skills/testing-strategy/SKILL.md`](.agents/skills/testing-strategy/SKILL.md) — ownership and security test invariants.
- [`docs/firebase.md`](docs/firebase.md) — Firebase Auth, Analytics, Hosting rewrites.
- [`docs/deployment.md`](docs/deployment.md) — server env, GCP, Hosting, Actions secrets.
- [`docs/do-not-reference/README.md`](docs/do-not-reference/README.md) — archive index; not implementation guidance.
- `AGENTS.md` — authoritative agent guidance (`CLAUDE.md` links to it).
- `.agents/skills/pgboxdb/SKILL.md` — disposable Postgres skill and hard rules.
- `packages/ai-chat/README.md` — AI implementation map.

## License

Add your license.
