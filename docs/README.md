# Knowledgebase

Active documentation is grouped by concern. Start with
[architecture](architecture.md) for the system map, then use the package guides
for implementation work. **What to work on next is the one plan,
[next steps](next-steps.md).** Everything else here explains how the system
works; keep it true to the code. Files under `do-not-reference/` are historical
only.

## Current architecture and policy

- [Architecture](architecture.md) — local-first event log, Firebase Auth +
  Gateway, Cloud Run, and scale bets.
- **[Moving from Nest to the Go server](nest-to-go.md)** — which routes moved,
  which were dropped, and what is left before Nest can be deleted.
- **[Event log](event-log.md)** — local-first outbox, managed sync, `sync_event`,
  locks, compaction, projection.
- **[Firebase](firebase.md)** — Auth, emulator, Console, client session,
  claims, Analytics, Hosting rewrites.
- **[Deployment](deployment.md)** — server `.env` and Postgres, images and the
  Alchemy deploy, Gateway URL into `VITE_NEST_API_URL`, Hosting, GitHub Actions
  secrets.
- **[CI](ci.md)** — Workload Identity, Alchemy `admin` profile,
  `pnpm gcp:github`, and the Alchemy GCP workflow (step-by-step, with
  the error that belongs next to each command).

## Server

- [Server](server.md) — accounts, plans, résumé credits, the waitlist, managed
  sync and the admin routes.

## Desktop

- [Desktop](desktop.md) — Wails app: sign-in handoff, Go store and sync,
  shared UI, AI, embeddings and search, MCP, telemetry, updates, decisions.

## Web and frontend

- [Web product direction](web/direction.md) — users, brand, landing, editor,
  and assistants.

## Code-local references

These stay next to the code they describe:

- [Server README](../apps/go-api/README.md) — the Go API: routes, folders, rules,
  how to run and test it
- [AI implementation map (`@repo/ai-chat`)](../packages/ai-chat/README.md)
- [Desktop store data flow](../apps/desktop/internal/store/README.md)
- [Desktop install and release](../apps/desktop/docs/install.md)
- [Sync module map](../apps/web/src/modules/sync/README.md)
- [Playwright suite policy](../apps/web/e2e/TODO.md)
- [Testing skill](../.agents/skills/testing/SKILL.md)
- [Testing strategy skill](../.agents/skills/testing-strategy/SKILL.md)
- [PGBoxDB skill](../.agents/skills/pgboxdb/SKILL.md)
- [Production GCP (Alchemy)](../infra/gcp/README.md) — Cloud Run, API Gateway,
  compaction, budgets, spend guard
- [GCP Pulumi experiment](../infra/experimental-gcp-pulumi/README.md) — unused
  Pulumi sketch of the same topology
- [AWS CDK experiment](../infra/experimental-aws-cdk/README.md) — unused CDK sketch
  for hosting Nest on AWS

## Archive

- [Do not reference](do-not-reference/README.md) — provenance and reasons for
  quarantined documents. Never use it for current implementation decisions.
