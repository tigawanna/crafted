# Start from here

Open this first: what's true now, what the owner needs to answer, and the
queue in order. Plans hold the detail. Keep "Where things stand" under 15
lines. At the end of each session, drop finished queue items (or fold them
into one line below) and move answered owner rows into the plan they belong to.

## Where things stand (as of 2026-12-15)

- Only `main` deploys; pushing `feat/desktop` is safe. `main` = `feat/desktop` as of 2026-12-15 (fast-forward to f8946d58; web Hosting and GCP deployed).
- The 2026-12-15 cleanup handoff is done and archived ([do-not-reference/desktop](../do-not-reference/desktop/handoff-2026-12-15-desktop-cleanup.md)): Go under `internal/`, SQLite on liustack (Turso gone), React `<Activity>` tabs, app icon, in-app updater.
- Search by meaning runs on device: EmbeddingGemma 2 on LiteRT, models in the machine-wide `~/.cache/litert-models` shared with Tangerine ([04-03 → Built](04-03-embeddings-and-search.md#built-2026-12-15)). Ctrl+K palette fuses keyword and semantic hits; Settings → Embeddings has Models / Index / Activity tabs; background work shows in the status bar with Stop and Pause.
- Owner has run the app with the embeddings work (2026-12-15); the palette with real merged results and Stop/Pause haven't been checked there yet.
- The updater ships unsigned: `internal/updater/updater-public-key.txt` is empty. `desktop-v0.1.0` (pre-liustack, no updater) is the only release, so its users reinstall once.
- AI runs in the page with the user's OpenRouter key; desktop has every AI surface but hasn't run with a real key. The page assistant has `semantic_search` (2026-12-17).
- Performance and telemetry (2026-12-17, [06](06-performance-and-telemetry.md)): status bar CPU · memory, Settings → Performance, spikes with activities, agent tool-call traces in `~/.local/state/CraVfted/agent-runs`. Background index passes are paced to half a core; none of this has run in the real app yet.
- Sync preflight (`GET /api/sync/access`) is deployed (2026-12-15): the gateway answers 401 without a token. Not yet tried with a signed-in account.

## Owner input needed

Fill in the last column; the next session acts on it and clears answered rows.

| #   | Question                                                          | Context                                                                                                                                                                                                      | Your answer |
| --- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| 1   | Run the desktop AI check (queue 7)? It needs your OpenRouter key. | Add the key yourself in Settings → AI; the session never sees it.                                                                                                                                            |             |
| 2   | Sign updates before the next release?                             | `go run ./cmd/release-sign keygen`, add `UPDATER_SIGNING_KEY` as a repo secret, commit the public key ([install.md](../../apps/desktop/docs/install.md)). Unsigned still checks the release's checksum file. |             |

## Queue (in order)

1. **Check the new UI in the real app** (`task dev` in `apps/desktop`):
   - Ctrl+K: keyword hits appear at once, then re-rank with meaning hits;
     spinner and its tooltip while waiting; `>` lists commands; Enter opens.
   - Settings → Embeddings: model rows (in use / downloaded / dashed),
     hover, click to switch, show in folder (opens the file manager with the
     file selected), delete warning names Tangerine.
   - Status bar: a re-index shows with %, the popover's Stop and Pause for
     15 min, the pause shows until it ends, Resume runs the catch-up pass.
   - Performance (2026-12-17): the status bar's CPU · memory updates every
     2 s; Settings → Performance charts fill in; a startup catch-up pass no
     longer pins a core; an assistant run with a failing tool shows under
     Assistant tools and in `agent-runs/*.jsonl`; `semantic_search` answers
     with `mode: "hybrid"` once a model is ready.

2. **Stamp owners before sync** (owner decision, 2026-12-13; nothing built
   yet). Desktop rows are created with `userId` null. Sync stays off until
   the user signs in; right before a push, stamp every event with no owner
   with the signed-in user's id. Nest's user id isn't the Firebase uid, so
   read it from the sync session, not Firebase. This also fixes "Clone asks
   you to sign in" ([backlog → Known issues](backlog.md#known-issues)).

3. **Assistant `semantic_search` tool** ([04-03 → Order of work](04-03-embeddings-and-search.md#order-of-work) step 8):
   wrap `Service.Search` for the desktop assistant, returning collection,
   key, title and route so answers can link rows. Then the OpenRouter
   embedding source (step 5) for users who don't want a local model.

4. **Release desktop-v0.2.0** (after owner input #2): the first release
   with the updater. Build and launch on macOS and Windows first: liustack
   has only run on Linux, and LiteRT's downloaded library may need
   Gatekeeper / DLL search-path care
   ([03 → Remaining work](03-local-persistence.md#remaining-work-start-here) #2,
   [04-03 → Risks](04-03-embeddings-and-search.md#risks)).

5. **Page-assistant tool inventory.** For every dashboard page and Settings
   category: what a user would ask, which tools answer it, new or existing.
   Starting ideas: Settings (theme, colours, size in plain language), Sync
   events (what's pending/failed, next slot, retry/discard), Embeddings
   (re-index, pause). Write it as a table in a new
   [04-02](04-02-ai-tools.md) section; build only after the owner reviews it.

6. **Phase 3 exit gate on liustack** ([03 → Remaining work](03-local-persistence.md#remaining-work-start-here) #1):
   create / edit / reorder / delete with and without network, quit during a
   sync, delete `local.db*` for a clean app, and server → desktop pull.

7. **Desktop AI with a key** (owner input #1): `edit_resume` on the AI
   tab, and chat history survives a restart
   ([04-01 exit gate](04-01-local-ai-in-browser.md#exit-gate)).

8. **Live checks** (deployed 2026-12-15):
   - Sync preflight: a verified account syncs; an unverified one is told
     why before any push.
   - Web: assistant calls `openrouter.ai`, `mutate_collection` shows the diff
     card, sync still pushes.
   - Sync slots: runs at :00/:15/:30/:45 (+≤30 s); a web edit reaches
     desktop by the next slot.
   - Custom sync server: point desktop at a local Nest, try both auth modes,
     switch back, confirm backup + re-insert.

9. **Fix the Playwright auth fixture.** `resume-editor-sync` and
   `resumes-list` fail with "Could not find test user"
   (`apps/web/e2e/support/database.ts`) before any sync code runs.

10. **AI tools baseline.** A few real conversations per pack, recorded in
    [04-02 §1](04-02-ai-tools.md#1-measure-first); then the résumé chat's
    `replace_resume_document` diff card and `edit_resume_section`
    ([04-02 §4](04-02-ai-tools.md#4-résumé-chat)).

11. **Split `SyncServerCard.tsx`** (428 lines) by responsibility.

12. **MCP on desktop:** Go tools built on `feat/desktop-mcp` ([05-mcp](05-mcp.md)); next: headless `cravfted mcp` after the two-writer check, then Settings → MCP and an export tool ([05 → Open](05-mcp.md#open)).

Shared with Tangerine: the models folder layout and `apps/<App>.json` are a
contract between the two apps (AGENTS.md → Desktop). Change them in both.
