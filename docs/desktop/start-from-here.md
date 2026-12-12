# Start from here (next session after 2026-12-12)

The one list to open first. Plans hold the detail; this says what to pick up
and in which order. Update it at the end of each session.

## Where things stand

- **AI runs in the page** on web (and will on desktop): TanStack `chat()` from
  `@repo/ai-chat`, user's own OpenRouter key, straight to OpenRouter. The Nest
  AI module, its Gateway routes and e2e specs are deleted (2026-12-12).
  [04-01](04-01-local-ai-in-browser.md)
- **AI tools, 04-02:** §1 measuring is in (usage log carries tool count, schema
  bytes, discovery/undiscovered/error calls; static baseline recorded).
  §2 and §3 done: `query_collection` is eager with `where` / `orderBy` /
  `fields`, reads `resume` rows and the `resumeView` / `jobView` views; the
  dashboard packs no longer stack or carry overlapping reads (job and
  résumé-list ~8 KB per call, from 16–20 KB). [04-02](04-02-ai-tools.md)
- **OpenRouter is the only provider** shipping. Others are long-term roadmap
  ([04-01 step 4](04-01-local-ai-in-browser.md#4-more-model-providers--long-term-roadmap-not-shipping-now)).
- **Production:** web and Nest from `feat/desktop` are deployed on every push
  to this branch while the owner is the only user (see "Deploying from this
  branch" in [backlog](backlog.md)). Postgres migration `0007_desktop_auth_code`
  ran on production (Neon) on 2026-12-12.

## Next, in order

1. **Sync schedule (D11).** The owner ships clock-aligned 15-minute slots in
   the sync packages. Bump those package versions here and confirm sync runs
   on the quarter hours (4 per hour).
2. **Check production** after the next deploy: a dashboard-assistant message
   goes to `openrouter.ai`; a `mutate_collection` approval shows the diff
   card; sync still pushes; the browser console shows the new tool numbers.
3. **AI tools: live baseline.** Run a few real conversations per pack and the
   résumé chat; record discovery/undiscovered/error calls in
   [04-02 §1](04-02-ai-tools.md#1-measure-first).
4. **AI tools: pack size call** ([04-02 §3](04-02-ai-tools.md#3-trim-packs-per-page)).
   `job` has 9 tools and `resume-list` 10 against the target of 8; all are
   domain tools. Owner decides whether to accept or drop one.
5. **AI tools: résumé chat** ([04-02 §4](04-02-ai-tools.md#4-résumé-chat)):
   diff view for `replace_resume_document` approval; consider
   `edit_resume_section` (31 eager tools, 24.7 KB per call).

## After that

- **Embeddings (D13 decided):** durable SQLite-backed workflow, an Embeddings
  settings page with per-collection status and actions, and a natural-language
  search bar on the dashboard landing
  ([04-01 → Embeddings](04-01-local-ai-in-browser.md#embeddings-d13-decided)).
- **Phase 3 gaps:** real-app exit gate on Turso, then pull from remote
  ([03 → Remaining work](03-local-persistence.md#remaining-work-start-here)).
- **04-01 step 3 and 5:** move the AI UI and client tools into shared
  packages, then mount them on desktop.
- **MCP on desktop:** spike first ([05-mcp → Order of work](05-mcp.md#order-of-work)).
  D14 and D15 are decided.

## Loose ends

- **Résumé rewrite approval** (`replace_resume_document`) still shows raw
  JSON; give it the diff view (04-02 §4).
- The OpenRouter key captured in `output.json`: the owner will revoke it once
  its small balance is used. Keep `output.json` out of git.

## Decisions waiting on the owner

- D10 is now "which embedding models to offer, and the default"
  ([README](README.md#decisions-needed-from-the-owner)).
