# 04-02 AI tools: fewer, smarter tools and clearer approvals

Status: **active focus (owner, 2026-12-10).** Before adding providers or new
surfaces, serve current users better: send the model less noise, lean on the
generic collection tools, and show users exactly what they approve.
Related: [04-01](04-01-local-ai-in-browser.md) (chat runs in the page),
[05-mcp](05-mcp.md) (the same tools over MCP).

## Done (2026-12-10)

- **Approval cards show a diff.** `mutate_collection` approvals in the
  dashboard assistant name the row ("Update application answer" + the
  question) instead of a UUID, and list each changed field with the old value
  in red and the new value in green, changed words highlighted
  (`diffWords`). Unchanged fields are listed on one line; a row missing from
  this device is flagged. Code:
  `apps/web/src/routes/_dashboard/-ai/-components/dashboard-assistant/mutation-preview/`.
- **No sync metadata in tool results.** `publicFields` drops `$`-prefixed
  keys (`$key`, `$synced`, `$origin`, `$collectionId`), which were sent on
  every row of every `query_collection` result.

## What the model got on 2026-12-10

Kept for the record; current packs are in §3.

- **Dashboard assistant:** packs per page (`packages/isomorphic/src/agentic/page-assistant-packs.ts`).
  `resume-list` stacks `jobPack` (which stacks `libraryPack`) plus five more:
  about 20 tools, most of them read tools that `query_collection` already
  covers (`list_jobs`, `get_job`, `list_resumes`, `get_resume`,
  `list_cover_letters`, `get_cover_letter`, `search_library`,
  `search_application_answers`).
- **Résumé chat:** 41 tools (`chatToolDefinitions`), several lazy.
- **Lazy discovery costs a round trip when the model guesses.** In a real
  run the model called `query_collection` before discovering it, got an
  error, discovered it, then called it again: two extra model calls.

## Plan

### 1. Measure first

- Log per run: tool count sent, tool-schema bytes, prompt tokens, and how
  many calls were discovery or errors. The usage log middleware in
  `@repo/ai-chat` already logs tokens; add the tool numbers there.
- Record a baseline for each pack and the résumé chat before changing tools.

**Done (2026-12-12).** The usage log (`packages/ai-chat/src/agent/usage-log.ts`,
counting in `tool-stats.ts`) now adds, per model call, `toolCount` and
`toolSchemaBytes`, and per run `modelCalls`, `maxToolCount`,
`toolSchemaBytesSent`, `toolCalls`, `discoveryCalls`, `undiscoveredCalls`
(a call to a tool not sent yet: the round trip above) and `toolErrors`. In the
browser these lines go to the console.

Static baseline before any tool change (`pnpm --dir packages/ai-chat
tool-baseline`). "First call" is what every model call carries before
discovery: eager tools plus the discovery tool. Bytes are the tool list as JSON
(name, description, JSON Schema).

| Agent                   | Tools | Eager | Lazy | First call: tools | First call: bytes | All schemas: bytes |
| ----------------------- | ----: | ----: | ---: | ----------------: | ----------------: | -----------------: |
| dashboard: library      |     3 |     1 |    2 |                 2 |              1081 |               3237 |
| dashboard: experience   |     9 |     7 |    2 |                 8 |              3068 |               5224 |
| dashboard: job          |    14 |    12 |    2 |                13 |             16642 |              18798 |
| dashboard: resume-list  |    19 |    16 |    3 |                17 |             19749 |              22393 |
| dashboard: cover-letter |     5 |     3 |    2 |                 4 |              2051 |               4207 |
| dashboard: none         |     1 |     1 |    0 |                 1 |               458 |                458 |
| résumé chat             |    40 |    31 |    9 |                32 |             24661 |              35176 |

What stands out:

- `start_first_resume` is 8 KB of schema (the full résumé shape), eager in
  `job` and `resume-list`: 40–50% of those packs' first call. It runs once
  per user; make it lazy.
- `query_collection` is lazy everywhere, which is the discovery round trip
  seen above. `mutate_collection` (2 KB) is fine lazy.
- In the résumé chat the two biggest (`create_resume`, `replace_resume_document`,
  ~4 KB each) are already lazy; the eager weight is 25 smaller section tools.

Still to record: live numbers (discovery and error calls per run) from a few
real conversations per pack, read off the console log.

### 2. Make the collection tools the default way to read and write

The pattern that works: one `query_collection` and one `mutate_collection`
take a collection name and a query, so the model composes the read instead of
picking from a dozen near-identical tools.

- **Richer queries, still declarative.** Extend `query_collection` with
  `fields` (pick columns), `where` (equality and `contains` on named fields),
  `orderBy`, and `limit`/`offset`. The model writes a JSON query; we never run
  model-written code. Validation stays per collection.
- **Joined views as virtual collections.** Reads that need a join today
  (a résumé with its sections, a job with its attached résumés) become
  read-only views queried the same way, such as `resumeView` and `jobView`,
  built from the existing assemblers.
- **Retire overlapping read tools** once the views exist: `list_*`, `get_*`,
  `search_library`, `search_application_answers` in the dashboard packs.
  Keep tools that do domain work the model can't compose: ranking,
  `start_resume_for_job`, `quote_pay_rate`, stats, résumé editing ops.
- **Make the core pair eager.** `query_collection` is the first call on
  almost every page; send it eagerly and keep `mutate_collection` lazy. That
  removes the discovery round trip seen above.

**Progress (2026-12-12).**

- Done: `query_collection` is eager in every pack and takes `where`
  (`eq` / `contains`, ANDed), `orderBy` and `fields`. It filters only the row's
  public fields, so hidden ones (`userId`, vectors) cannot be filtered on, and an
  unknown field name errors with the valid ones. The filter/sort/pick logic is
  shared in `packages/isomorphic/src/agentic/collection-query/` for desktop.
  `start_first_resume` is lazy. First call: `job` 16.6 → 10.3 KB, `resume-list`
  19.7 → 13.4 KB; `library` 1.1 → 2.6 KB (query now eager).
- Done: views. `query_collection` reads `resume` as flat rows (read-only;
  `mutate_collection` refuses it) and two read-only views by id: `resumeView`
  (the `get_resume` assembler; `fields` picks sections) and `jobView` (the
  `get_job` record with linked résumé ids). Items may now be nested JSON. Web:
  `apps/web/src/routes/_dashboard/-ai/-utils/local-collection-views.ts`.

### 3. Trim packs per page

- Stop stacking packs (`resume-list` ⊃ `job` ⊃ `library`). Each page gets the
  collection pair plus only its domain tools.
- Target: no dashboard pack over 8 tools.
- Owner (2026-12-13): `job` (9 tools) and `resume-list` (10) are accepted as they are.

**Done (2026-12-12).** Packs are written out in full in
`page-assistant-packs.ts`: the collection pair plus domain tools. The
dashboard no longer sends `list_jobs`, `get_job`, `list_resumes`, `get_resume`,
`list_cover_letters`, `get_cover_letter`, `search_library` or
`search_application_answers` (the résumé chat keeps them). Page prompts read
through `query_collection` and the views. `search_conversations` stays in the
library, cover-letter and none packs only.

| Pack         | Tools before → after | First call bytes: session start → now |
| ------------ | -------------------: | ------------------------------------: |
| library      |                3 → 3 |                           1081 → 2760 |
| experience   |                9 → 8 |                           3068 → 4290 |
| job          |               14 → 9 |                          16642 → 7765 |
| resume-list  |              19 → 10 |                          19749 → 8188 |
| cover-letter |                5 → 3 |                           2051 → 2760 |

Over target: `job` (9) and `resume-list` (10). Every tool left is domain work
the collection pair can't do: `save_job`, `quote_pay_rate` (save_job wants its
output), `rank_resumes_for_job`, `start_resume_for_job`, `start_first_resume`
(lazy), `ask_user`, `get_application_stats` (the jobs page's "How is my job
search going?"), plus `get_profile_overview` on résumé-list. Owner call: accept
9/10, or drop one (candidates: stats on the job pack, profile overview).

### 4. Résumé chat

- Apply the same idea to section edits: one `edit_resume_section` taking the
  section and an op, in place of per-section setters (`set_contacts`,
  `set_links`, `set_notes`, …), if the baseline shows those schemas are a
  large share of the prompt.
- Give `replace_resume_document` approval the same diff view: compare the
  current résumé JSON (`snapshotResumeJson`) with the proposed document,
  normalized to the same key order so the diff shows real changes only.

**Done (2026-12-12):** the `replace_resume_document` approval shows the diff:
current résumé JSON (`snapshotResumeJson`) vs the proposed document, keys
sorted on both sides (`proposedResumeDiff` in `resume-json-diff.ts`), only
changed lines plus context, with a "+N −M lines" count. The full document is
still one click away. Component: `ResumeAiTab/ResumeReplaceDiff.tsx`. Not yet
seen on a real run.

**Measured, not merged (2026-12-18).** The eager section editors are about
7 KB of the résumé chat's 24.6 KB first call. One `edit_resume_section` would
need a union of every section's fields, so it saves little and gives the model
a harder schema to fill. Instead the shared-library note left the four upsert
descriptions (the rule is now in `RESUME_TOOL_RULES`, appended even after a
custom prompt): first call 25173 → 24597 bytes.

### 5. Results the model can use

**Done (2026-12-18):** `query_collection` lists cut string fields over 400
characters with a "read this row by id" marker (`capLongText` in
`collection-query/query.ts`); a read by id, or naming the field in `fields`,
returns it whole.

- Cap long text fields in list results (first ~400 characters plus a
  `truncated` flag); full text comes from a read by `id`.
- Return `total` and `nextOffset` everywhere (already true for
  `query_collection`).

### 6. Settings page tools (done 2026-12-18)

The Settings page has its own `settings` pack instead of `none`:

| Tool | Kind | What it does |
| --- | --- | --- |
| `get_app_status` | read | Summary, issues and facts per area: sync, embeddings, performance, assistant tool calls, appearance (with theme and model ids) |
| `set_appearance` | write, lazy | Built-in or saved theme, interface and text size; returns the previous values for undo |
| `edit_custom_theme` | write, lazy | Create, update or delete a saved theme; returns WCAG contrast and warnings |
| `run_maintenance` | approval, lazy | Sync now, reindex, pause/resume indexing, cool-down, switch embedding model, clear performance history |

- Data comes from an `AppSettingsProvider` (`packages/ai-chat/src/tools/app-settings/provider.ts`). The desktop installs one in `apps/desktop/frontend/src/modules/app-settings/`; insights are computed in `ai-chat` so they are tested without Wails.
- `hostToolsForPack` drops the settings tools a host cannot back, so the web (no provider) sends only `ask_user` there.
- First call: 2951 bytes of tool schemas (3 tools); all schemas 5491 bytes.

## Exit gate

- Baseline and after numbers recorded for every pack and the résumé chat.
- No dashboard pack over 8 tools; no discovery-error round trips in the
  e2e playbooks.
- Every approval card shows what changes, not an id.
