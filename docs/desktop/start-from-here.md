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
- **AI UI is shared and mounted on desktop (2026-12-12):** tools and chat
  logic in `@repo/ai-chat`, UI in `@repo/ui/src/ai`. Desktop has the résumé
  AI tab, the dashboard assistant, Settings → AI, and mirrored cover-letter,
  answers and skills pages. Built and type-checked; not yet run in the app
  with a real key ([04-01 step 5](04-01-local-ai-in-browser.md#5-desktop-wiring)).
- **OpenRouter is the only provider** shipping. Others are long-term roadmap
  ([04-01 step 4](04-01-local-ai-in-browser.md#4-more-model-providers--long-term-roadmap-not-shipping-now)).
- **Production:** only `main` deploys (owner, 2026-12-12). Production still
  runs the 2026-12-10 `feat/desktop` build until the next `main` deploy
  ([backlog → Deploying](backlog.md#deploying)). Postgres migration
  `0007_desktop_auth_code` ran on production (Neon) on 2026-12-12.

## Next, in order

1. **Sync schedule (D11).** The owner ships clock-aligned 15-minute slots in
   the sync packages. Bump those package versions here and confirm sync runs
   on the quarter hours (4 per hour).
2. **Desktop AI in the real app:** `task dev` in `apps/desktop`, add a key in
   Settings → AI, run `edit_resume` on the AI tab, restart and confirm the
   chat history is still there (04-01 exit gate).
3. **Check the work locally** (production won't have it until `main`): a
   dashboard-assistant message goes to `openrouter.ai`; a `mutate_collection`
   approval shows the diff card; sync still pushes; the browser console shows
   the new tool numbers.
4. **AI tools: live baseline.** Run a few real conversations per pack and the
   résumé chat; record discovery/undiscovered/error calls in
   [04-02 §1](04-02-ai-tools.md#1-measure-first).
5. **AI tools: pack size call** ([04-02 §3](04-02-ai-tools.md#3-trim-packs-per-page)).
   `job` has 9 tools and `resume-list` 10 against the target of 8; all are
   domain tools. Owner decides whether to accept or drop one.
6. **AI tools: résumé chat** ([04-02 §4](04-02-ai-tools.md#4-résumé-chat)):
   the `replace_resume_document` diff card is in; look at it on a real run.
   Then consider `edit_resume_section` (31 eager tools, 24.7 KB per call).

## After that

- **Embeddings (D13 decided):** a build is proposed in
  [04-01 → Embeddings](04-01-local-ai-in-browser.md#embeddings-d13-decided):
  OpenRouter's embeddings API with the user's key, calls from the page, the
  job queue and status in Go. Owner to confirm it and pick the default model
  (D10), then build in the order listed there.
- **Phase 3 gaps:** real-app exit gate on Turso, then pull from remote
  ([03 → Remaining work](03-local-persistence.md#remaining-work-start-here)).
- **MCP on desktop:** spike first ([05-mcp → Order of work](05-mcp.md#order-of-work)).
  D14 and D15 are decided.

## Loose ends

- The OpenRouter key captured in `output.json`: the owner will revoke it once
  its small balance is used. Keep `output.json` out of git.

## Decisions waiting on the owner

- D10 is now "which embedding models to offer, and the default"
  ([README](README.md#decisions-needed-from-the-owner)).
