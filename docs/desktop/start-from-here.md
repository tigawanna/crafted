# Start from here (next session after 2026-12-10)

The one list to open first. Plans hold the detail; this says what to pick up
and in which order. Update it at the end of each session.

## Where things stand

- **AI runs in the page** on web (and will on desktop): TanStack `chat()` from
  `@repo/ai-chat`, user's own OpenRouter key, straight to OpenRouter. No
  sign-in or credit check on chat; only sync talks to our backend.
  [04-01](04-01-local-ai-in-browser.md)
- **Approval cards show a field diff** for `mutate_collection`; tool results
  no longer carry `$` sync fields. [04-02](04-02-ai-tools.md)
- **OpenRouter is the only provider** shipping. Others are long-term roadmap
  ([04-01 step 4](04-01-local-ai-in-browser.md#4-more-model-providers--long-term-roadmap-not-shipping-now)).
- **Production:** web and Nest from `feat/desktop` are deployed on every push
  to this branch while the owner is the only user (see "Deploying from this
  branch" in [backlog](backlog.md)).

## Tomorrow, in order

1. **Check production.** On the live site: send a dashboard-assistant
   message and confirm the network tab shows `openrouter.ai`, not the API;
   approve one `mutate_collection` change and check the diff card; confirm
   sync still pushes.
2. **AI tools: measure** ([04-02 §1](04-02-ai-tools.md#1-measure-first)).
   Add tool count, tool-schema bytes and discovery/error calls to the usage
   log; record a baseline per pack and for the résumé chat.
3. **AI tools: collection pair first** ([04-02 §2](04-02-ai-tools.md#2-make-the-collection-tools-the-default-way-to-read-and-write)).
   Send `query_collection` eagerly; add `fields` / `where` / `orderBy`; then
   the first read view (`resumeView`).
4. **AI tools: trim packs** ([04-02 §3](04-02-ai-tools.md#3-trim-packs-per-page)).
   Stop stacking packs; retire overlapping `list_*` / `get_*` reads.

## After that

- **Phase 3 gaps:** real-app exit gate on Turso, then pull from remote
  ([03 → Remaining work](03-local-persistence.md#remaining-work-start-here));
  clock-aligned sync in the packages
  ([03 → Clock-aligned sync](03-local-persistence.md#clock-aligned-sync-package-work)).
- **04-01 step 3 and 5:** move the AI UI and client tools into shared
  packages, then mount them on desktop.
- **MCP on desktop:** spike first ([05-mcp → Order of work](05-mcp.md#order-of-work)).
  D14 and D15 are decided.

## Loose ends

- **Nest AI module** (`apps/nest/src/ai/`) is no longer called by web. Delete
  it, its Gateway routes and e2e specs once production has run a while on
  in-page chat.
- **Postgres migration `0007_desktop_auth_code`** must run on production
  before desktop sign-in works against it. Needs an explicit go-ahead.
- **Résumé rewrite approval** (`replace_resume_document`) still shows raw
  JSON; give it the diff view (04-02 §4).
- Revoke the OpenRouter key that was captured in `output.json`, and keep
  `output.json` out of git.

## Decisions waiting on the owner

- D10–D11 (sync jitter and slot length): [README](README.md#decisions-needed-from-the-owner)
- D13 (where embeddings run): [04-01](04-01-local-ai-in-browser.md#decisions-needed)
