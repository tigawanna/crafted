# Start from here

Open this first. It has three parts: what's already true, what the owner
needs to answer, and the queue in order. Plans hold the detail. Keep "Where
things stand" under 15 lines. At the end of each session, move finished
queue items there in a line or less, or drop them.

## Where things stand (as of 2026-12-12)

- AI runs in the page (TanStack `chat()` in `@repo/ai-chat`) with the user's own OpenRouter key; Nest's AI module is deleted.
- AI code is shared: tools and chat logic in `@repo/ai-chat`, UI and hooks in `@repo/ui/src/ai`; web keeps only publishing.
- Desktop has the résumé AI tab, dashboard assistant, Settings → AI, and cover-letter, answers and skills pages. It's built but hasn't run with a real key yet.
- AI tools ([04-02](04-02-ai-tools.md)) §1–3 done. `query_collection` is eager, with filters and views. Packs are ~8 KB a call, down from 16–20 KB.
- Only `main` deploys; pushing `feat/desktop` is safe. `main` = `feat/desktop` as of 2026-12-12; web and Nest deployed that day (web also by hand: `firebase deploy --only hosting` from a clean worktree, `VITE_NEST_API_URL` = the gateway).
- Postgres migration `0007_desktop_auth_code` ran on production (Neon).
- Embeddings and search are planned in [04-03](04-03-embeddings-and-search.md), with lower priority than the rest of the queue.
- Sync slots (D11) built in both packages; desktop syncs at :00/:15/:30/:45 UTC. Published: `event-sourced-go` v0.1.0 (desktop uses it, no `replace`) and `event-sourced-collection` 0.0.17 (catalog bumped; web syncs on the same slots through `startAutoSync`).
- Desktop can sync with a custom server (Settings → Sync server: token in the OS keychain or forwarded sign-in; switching backs up, resets, re-inserts). Dead-letter retry/discard and a next-slot countdown (`SyncSchedule()`) on the events page. Desktop `desktop-v0.1.0` released (Linux, macOS, Windows); the landing page has `#desktop`, "Copy install script" buttons and real GitHub links.
- `wails3 dev` reads `apps/desktop/.env` (see `.env.example`); the frontend now waits for the Wails host, so Linux no longer falls back to sample data.
- The dashboard credits card is removed (it fetched the wallet on every dashboard visit); Profile still shows credits until queue item 1 moves them.
- `output.json` holds an OpenRouter key the owner will revoke; keep it out of git.

## Owner input needed

Fill in the last column; the next session acts on it and clears answered rows.

| #   | Question                                                                                                       | Context                                                                                                                                               | Your answer |
| --- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 2   | Dashboard packs: `job` has 9 tools and `résumé-list` 10, against a target of 8. Accept, or drop one?           | Candidates to drop: `get_application_stats`, `get_profile_overview` ([04-02 §3](04-02-ai-tools.md#3-trim-packs-per-page)).                            |             |
| 3   | New rows created on desktop have no owner (`userId` null). Is that fine, with Nest stamping the owner on push? | Nest's user id isn't the Firebase uid, so desktop can't fill it from the session.                                                                     |             |
| 4   | Default local embedding model and quantization?                                                                | EmbeddingGemma 300M as ONNX: fp32, q8 or q4 (q4 is smallest, q8 ≈ full quality) ([04-03 §1](04-03-embeddings-and-search.md#1-two-embedding-sources)). |             |
| 5   | Offer EmbeddingGemma 2 (740M, multimodal) as well?                                                             | Only if an ONNX build exists. It's bigger, and we only need text.                                                                                     |             |
| 6   | Which project did "FluStack" mean (the pure-Go SQLite queue)?                                                  | Plan default: our own `embedding_jobs` table in the same Turso database, so job and data share one transaction.                                       |             |
| 7   | May the Go worker read the OpenRouter key from the local settings row for remote embeddings?                   | The key is already stored in the Go database; it would only be sent to OpenRouter.                                                                    |             |
| 8   | Vector size: full 768, or cut to 256?                                                                          | 256 is a third of the disk and faster to search, at a small quality cost.                                                                             |             |
| 9   | Re-index interval: is 14 days OK?                                                                              | The same model on the same text gives the same vectors, so it mostly matters after changes.                                                           |             |
| 10  | Search hits for talks, projects, notes and other list-only pages: add `?open=<id>` to open that row's sheet?   | Those pages have no detail route today.                                                                                                               |             |
| 11  | Which OpenRouter embedding models go on the short list?                                                        | Checked against `GET /api/v1/embeddings/models`.                                                                                                      |             |

## Queue (in order)

1. **Tomorrow: ask before syncing, and move credits into Settings** (owner,
   2026-12-12; server and AI credits are nearly used up). The server should
   only be hit when a sync is due and the user is allowed to sync.
   - **Today's gap:** `POST /api/sync/events` checks only sign-in and bans
     (`apps/nest/src/sync/sync.controller.ts`). Nothing checks the
     premium/waitlist claim or credits before a whole batch is uploaded, so
     a refused user still costs us the upload.
   - **Preflight:** add a tiny Nest endpoint (e.g. `GET /api/sync/access`)
     that answers `{ allowed, reason }` from the claim and credits, with no
     body to upload. Web (`startAutoSync`) and desktop (`event-sourced-go`
     transport, or a gate in `store/autosync.go`) call it once before a push
     and only push on `allowed`. Cache the answer until the next slot. Also
     enforce the same check on push itself, since clients can skip it.
   - **Credits UI:** no wallet fetch on page load anywhere. Show credits in
     Settings (Profile row stays until then), fetched when that page opens.
     When a sync is refused for credits or claim, show the reason in
     Settings and the sync status, not a toast on every slot.
   - Read [firebase.md](../firebase.md) first: claims are set by Nest,
     enforcement stays in Nest, Postgres is the source of truth.
2. **Tomorrow: make every list page look and behave like Résumés** (owner,
   2026-12-12, with screenshots). Load the `paginated-list-pattern` and
   `web-ui` skills first. The model: title and Add button on one row; search
   bar below with sort and filters beside it; grid/table switch; column
   picker in table view; page numbers. Résumés, Jobs, Cover letters, Sync
   events and Settings already fit (`EventSourcedListScaffold`).
   - **Grid/table switch:** one button, like the theme toggle. It shows the
     icon of the _other_ view, and a click switches to it
     (`packages/ui/src/library/EntityViewToggle.tsx`, now a two-button
     segment). Every list gets it.
   - **Column picker** in table view on every list
     (`library/ResponsiveEntityTable.tsx`).
   - **Application answers** (`application-answers/ApplicationAnswerList.tsx`):
     groups by job and isn't paginated. Bring it onto the same pattern:
     paginated, sort/filter, grid/table; keep "by job" as a filter or sort,
     not a separate layout.
   - **Assistant skills** (`assistant-skills/AssistantSkillPage.tsx`): built
     outside the pattern entirely (centred column, no search, no paging).
     Rebuild it on `EventSourcedListScaffold` like the others.
   - Same shared components on web and desktop; check both.
3. **Then: tools for the page assistant** (the floating
   dashboard assistant; owner's request, 2026-12-12). Go through every
   dashboard page and Settings section and list what a user could ask there,
   then decide the tools each page's pack should expose. Most pages need only
   `query_collection` / `mutate_collection`, which already exist; look for
   the places where a dedicated tool does more. Starting ideas:
   - **Settings:** change theme, colours, size and other saved settings in
     plain language (they are already rows, so a typed tool over them).
   - **Sync events:** explain what's pending, failed or in the dead letter,
     when the next sync runs (`SyncSchedule()`), and offer retry or discard.
   - Every other page: what's missing from collection read/write alone.

   Write the result as a per-page table (page → questions → tools → new or
   existing) in [04-02](04-02-ai-tools.md) as a new section, keeping packs
   near the 8-tool target (input #2). Build only after the owner reviews it.

4. **Desktop AI in the real app** (needs the owner's key). Run `task dev` in
   `apps/desktop`, add a key in Settings → AI, run `edit_resume` on the AI
   tab, and check the chat history survives a restart
   ([04-01 exit gate](04-01-local-ai-in-browser.md#exit-gate)).
5. **Check web live** (now on `main` and deployed):
   - The assistant calls `openrouter.ai`.
   - A `mutate_collection` approval shows the diff card.
   - Sync still pushes.
   - The console shows the tool numbers.
6. **Sync slots live check (D11):** web and desktop both run
   `align` now. With sync on, watch the Nest log (or the sidebar status) for
   runs at :00/:15/:30/:45 plus up to 30 s, and check a web edit reaches
   desktop by the next slot. Web Playwright: `resume-editor-sync` and
   `resumes-list` fail before any sync code ("Could not find test user" from
   the Auth Emulator fixture; workbench never opens), with or without this
   change; fix the fixture first.
7. **AI tools: live baseline.** A few real conversations per pack; record
   discovery, undiscovered and error calls in
   [04-02 §1](04-02-ai-tools.md#1-measure-first). Then act on input #2.
8. **Résumé chat:** look at the `replace_resume_document` diff card on a real
   run, then consider `edit_resume_section` (31 eager tools, 24.7 KB a call)
   ([04-02 §4](04-02-ai-tools.md#4-résumé-chat)).
9. **Custom sync server live check:** point Settings → Sync server at a
   local Nest (`.env` → `CRAVFTED_API_URL`), try both auth modes, switch
   back to Cravfted cloud, and confirm the backup and re-insert. Watch the
   events-page countdown reach 0 and the outbox empty within 30 s. Split
   `SyncServerCard.tsx` (427 lines, over the 200 ceiling) by responsibility.
10. **Phase 3 gaps:** the real-app exit gate on Turso, then pull from remote
    ([03 → Remaining work](03-local-persistence.md#remaining-work-start-here)).
11. **MCP on desktop:** spike first
    ([05-mcp → Order of work](05-mcp.md#order-of-work)).
12. **Embeddings and search:** spike 1 (Go tokenizer + ONNX) and spike 2
    (FTS5 on tursogo), then keyword search before embeddings
    ([04-03 → Order of work](04-03-embeddings-and-search.md#order-of-work)).
    Needs inputs #4–#11 before step 5 of that plan.
