# Start from here

Open this first: what's true now, what the owner needs to answer, and the
queue in order. Plans hold the detail. Keep "Where things stand" under 15
lines. At the end of each session, drop finished queue items (or fold them
into one line below) and move answered owner rows into the plan they belong to.

## Where things stand (as of 2026-12-13)

- Only `main` deploys; pushing `feat/desktop` is safe. `main` = `feat/desktop` as of 2026-12-12 (web + Nest deployed).
- AI runs in the page (`@repo/ai-chat` + `@repo/ui/src/ai`) with the user's OpenRouter key; desktop has every AI surface but hasn't run with a real key.
- AI tools ([04-02](04-02-ai-tools.md)) §1–3 done: eager `query_collection`, packs ~8 KB a call.
- Sync: 15-minute UTC slots on web and desktop; custom sync server on desktop; `desktop-v0.1.0` released for all three OSes.
- Sync preflight (`GET /api/sync/access`) is built on web, desktop and Nest but **not deployed**.
- Desktop dashboard has the library search (shared in `packages/ui/src/dashboard-home/search/`); desktop Settings is a VS Code-style rail + pane with a filter. Neither checked in the Wails app yet.
- Owner answers for RAG are in [04-03 → Owner decisions](04-03-embeddings-and-search.md#owner-decisions-2026-12-13).
- `output.json` holds an OpenRouter key the owner will revoke; keep it out of git.

## Owner input needed

Fill in the last column; the next session acts on it and clears answered rows.

| #   | Question                                                          | Context                                                                         | Your answer |
| --- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------- | ----------- |
| 1   | Merge `feat/desktop` into `main` to ship the sync preflight?      | Merging deploys web and Nest. Preflight blocks pushes from unverified accounts. |             |
| 2   | Run the desktop AI check (queue 4)? It needs your OpenRouter key. | Add the key yourself in Settings → AI; the session never sees it.               |             |

## Queue (in order)

1. **RAG: spikes, then keyword search** ([04-03 → Order of work](04-03-embeddings-and-search.md#order-of-work)).
   Spike 1: Go tokenizer + ONNX running EmbeddingGemma q4. Spike 2: FTS5 on
   tursogo, and whether liustack/sqlite's job queue runs there. Then
   `search_documents` + keyword `SearchService` behind the dashboard search.
   All owner inputs are answered.

2. **Stamp owners before sync** (owner decision, 2026-12-13). Desktop rows
   are created with `userId` null. Sync stays off until the user signs in;
   right before a push, stamp every event with no owner with the signed-in
   user's id. Nest's user id isn't the Firebase uid, so read it from the
   sync session, not Firebase.

3. **Page-assistant tool inventory.** For every dashboard page and Settings
   category: what a user would ask, which tools answer it, new or existing.
   Starting ideas: Settings (theme, colours, size in plain language), Sync
   events (what's pending/failed, next slot, retry/discard). Write it as a
   table in a new [04-02](04-02-ai-tools.md) section; build only after the
   owner reviews it.

4. **Desktop in the real app** (`task dev` in `apps/desktop`; needs owner
   input #2 for the AI part):
   - Dashboard search opens, finds rows, and links to résumés, jobs and
     experiences; Settings rail, filter and `/settings#sync` (status bar).
   - With a key: `edit_resume` on the AI tab, and chat history survives a
     restart ([04-01 exit gate](04-01-local-ai-in-browser.md#exit-gate)).

5. **Live checks** (after the next deploy):
   - Web: assistant calls `openrouter.ai`, `mutate_collection` shows the diff
     card, sync still pushes.
   - Sync slots: runs at :00/:15/:30/:45 (+≤30 s); a web edit reaches
     desktop by the next slot.
   - Custom sync server: point desktop at a local Nest, try both auth modes,
     switch back, confirm backup + re-insert.

6. **Fix the Playwright auth fixture.** `resume-editor-sync` and
   `resumes-list` fail with "Could not find test user" (Auth Emulator) before
   any sync code runs.

7. **AI tools baseline.** A few real conversations per pack, recorded in
   [04-02 §1](04-02-ai-tools.md#1-measure-first); then the résumé chat's
   `replace_resume_document` diff card and `edit_resume_section`
   ([04-02 §4](04-02-ai-tools.md#4-résumé-chat)).

8. **Split `SyncServerCard.tsx`** (427 lines) by responsibility.

9. **Phase 3 gaps:** real-app exit gate on Turso, then pull from remote
   ([03 → Remaining work](03-local-persistence.md#remaining-work-start-here)).

10. **MCP on desktop:** spike first ([05-mcp → Order of work](05-mcp.md#order-of-work)).
