# Next steps

The one plan for the whole repo. Open this first: what's true now, what the
owner needs to answer, and the queue in order. How things work lives in the
explanatory docs ([docs/README.md](README.md)); this file holds only open work.
At the end of a session, delete finished queue items (git history is the
record) and move answered owner rows into the step they unblock.

## Where things stand (2026-12-31)

- Production runs from `main` only: web on Firebase Hosting, the API
  on Cloud Run behind API Gateway (Alchemy, `infra/gcp`). Sync runs on the Go
  server (`apps/sync`) since 2026-12-31. The rest of the API has moved there on
  the branch `feat/retire-nest`, not merged yet; until then it runs on Nest.
  Feature branches push but never deploy. Postgres migrations need an explicit go-ahead each time.
- AI runs in the page on web and desktop with the user's OpenRouter key; the
  server has no AI routes.
- Desktop ([docs/desktop.md](desktop.md)) has sign-in, the Go store on liustack
  with typed tables and slot sync, the shared dashboard and AI, on-device
  embeddings with the Ctrl+K palette, local telemetry, the in-app updater and
  headless MCP tools (merged 2026-12-20).
- Much of the desktop work has not run in the real app yet: the palette's
  merged results, Stop/Pause, Settings → Performance, `semantic_search`, the
  AI with a real key, and the phase 3 offline checks.
- The only desktop release is `desktop-v0.1.0` (before liustack and the
  updater), so its users reinstall once. Updates ship unsigned today.
- The sync preflight (`GET /api/sync/access`) is deployed but untried with a
  signed-in account. Weekly compaction is deployed paused and dry-run.

## Owner input needed

Fill in the last column; the next session acts on it and clears answered rows.

| #   | Question                                                         | Context                                                                                                                                                                                                                                                          | Your answer |
| --- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 1   | Run the AI checks with a real key (queue 5)?                     | Add your OpenRouter key yourself in Settings → AI; the session never sees it.                                                                                                                                                                                    |             |
| 2   | Sign desktop updates before the next release (queue 7)?          | `go run ./cmd/release-sign keygen …`, add `UPDATER_SIGNING_KEY` as a repo secret, commit the public key ([install.md](../apps/desktop/docs/install.md#signing-updates)). Unsigned still checks the release's checksum file.                                      |             |
| 3   | Run a compaction dry run in production, then unpause (queue 12)? | Production job; needs your go-ahead. The schedule stays paused and `COMPACTION_DRY_RUN=true` until then.                                                                                                                                                         |             |
| 4   | Still want client-side compaction (queue 14)?                    | `compactOnClient` has been an empty stub since launch; server compaction covers the log today.                                                                                                                                                                   |             |
| 5   | What is the 40-résumé plan called, and what does it cost?        | The code calls it `max` (`apps/sync/internal/resumes/limit.go`). Nothing sells or grants it yet, so "upgrade" has nowhere to go.                                                                                                                                 |             |
| 6   | Merge `feat/retire-nest` (queue 13)?                             | Merging deploys: every route goes to the Go server, and Nest stays as the way back. No database change.                                                                                                                                                          |             |
| 7   | Run the three Firebase setup commands (queue 13)?                | Desktop sign-in and custom claims (premium, admin, credits) cannot work in production without them, and only an owner of the Firebase project can: [Firebase](firebase.md#letting-the-server-act-in-firebase-once).                                              |             |
| 8   | Show the Credits page in production?                             | It is hidden until the web app is built with `VITE_CREDITS_ENABLED=true`. That one setting also stops signed-in free accounts from creating résumés (`resume-credit-guard`), and nothing deducts credits yet. Showing the page alone needs a small change first. |             |

## Queue (in order)

1. **Check the new desktop UI in the real app** (`pnpm desktop:dev`):
   - Ctrl+K: keyword hits at once, then re-ranked with meaning hits; spinner
     while waiting; `>` lists commands; Enter opens the row.
   - Embeddings page: model rows (in use / downloaded), switch, show in
     folder, the delete warning names Tangerine; a re-index shows in the
     status bar with %, Stop and Pause work, Resume runs the catch-up pass.
   - Settings → Performance: status bar CPU · memory updates every 2 s, charts
     fill, a startup catch-up pass doesn't pin a core, a failing assistant
     tool shows under Assistant tools and in `agent-runs/*.jsonl`.
   - An outside agent while the app is open (connect it from Settings →
     Agents): the preview opens and highlights each edit, the status bar says
     working and then finished, and nothing moves while you type.

2. **Desktop exit checks.**
   - Store, offline: create / edit / reorder / delete résumé rows with and
     without network; quit and relaunch; quit during a sync (exits promptly);
     delete `~/.local/share/CraVfted/local.db*` for a clean app; an edit on
     web appears on desktop after the next slot.
   - Sign-in on real devices: `cravfted://` opens the running app from the
     `.deb`, macOS and Windows installs; the loopback fallback works; both
     against a local server and through the Gateway; the refresh token survives
     a restart; sign-out clears the keychain entry.

3. **Live production checks.**
   - Sync server, right after its first deploy: a signed-in web and desktop
     sync through the Gateway, preflight from the web origin, the balance in
     Settings, admin stats, and a cold start after 15 idle minutes. Way back:
     `docs/deployment.md`, Rollback.
   - Sync preflight: a verified account syncs; an unverified one is told why
     before any push.
   - Sync slots: runs at :00/:15/:30/:45 (+≤30 s); a web edit reaches desktop
     by the next slot.
   - Custom sync server: point desktop at a local server, try both auth modes,
     switch back, confirm backup and re-insert.

4. **AI with a real key** (owner input 1).
   - Web: the `edit_resume` playbook end to end; `mutate_collection` shows the
     diff card; the edit syncs.
   - Desktop: the résumé AI tab completes `edit_resume`; chat history survives
     a restart.
   - The `replace_resume_document` diff card on a real run.
   - Record live numbers (discovery and failed calls per run, from the usage
     log) for a few conversations per page pack.

5. **Release `desktop-v0.2.0`** (after owner input 2), the first release with
   the updater. First build and launch on macOS and Windows: liustack and the
   downloaded LiteRT library have only run on Linux (watch Gatekeeper
   quarantine and Windows DLL search paths). Show the model licence link
   before a model download.

6. **MCP follow-ups.** A per-install token (the server is on by default, and
   other accounts on a shared computer can reach the port); small résumé edits
   such as "set the summary" or "reorder a section"; a picture of the PDF for
   the agent, so it sees a spill onto page two; an export tool that writes a
   résumé's PDF or JSON to a chosen path or returns a deep link; deleting a
   library row leaves it listed in résumé layouts (same as the page today).

7. **Page-assistant tool inventory.** For each dashboard page and Settings
   category: what a user would ask, which tools answer it, new or existing.
   Write it as a table for owner review; build only after that.

8. **Embeddings.** An OpenRouter embedding source (same EmbeddingGemma model,
   only when the user picks it, off if OpenRouter doesn't list it); then index
   generations so a re-index builds beside the active one and swaps in.

9. **Infra** (owner input 3 for the production steps). Execute a compaction
   dry run, then unpause the weekly schedule; add the compaction failure
   alert; add a flag so a deploy after a spend-guard trip does not re-enable
   API Gateway.

10. **Selling résumé credits** (owner input 5). Payments, granting the bigger
    plan, and an upgrade link where the limit is shown. Then remove the old
    monthly wallet: `CREDIT_POLICY`, `internal/wallet`, the `/api/credits` routes,
    `resume-credit-guard` and the credits pages.

11. **Server hardening.** The web app's own admin check never runs
    (`routes/_dashboard/admin/route.tsx` is not a layout; the file should be
    `layout.tsx`), so a non-admin sees empty admin pages; the server refuses the
    data. Coordinated account deletion, revocation policy, claim reconciliation,
    admin ban/entitlement controls, forced-refresh retries and cache clearing.

12. **Client event log** (owner input 4). Client compaction proposals (web's
    `compactOnClient`, then desktop), unsent outbox coalescing, multi-device
    convergence tests, library prune UX. Seeded sample rows show a 1970
    "received" time because the mock sync backend stamps `timestamp: 0`
    (`event-sourced-collection`).

13. **Finish leaving Nest** (owner inputs 6 and 7). The code has moved; the record
    is [Moving from Nest to the Go server](nest-to-go.md). After the merge:
    - Check once in the browser: a public résumé, the waitlist form and claim, and
      the six [acceptance checks](nest-to-go.md#acceptance-checks) that need the
      live system.
    - After the Firebase setup: sign in from the desktop app, then look for rows in
      `auth_claim_outbox` that are not `delivered`.
    - Confirm that public rate limits see the visitor's address behind the
      Gateway (`clientAddress` in `apps/sync/internal/server/public.go` assumes
      the order of `X-Forwarded-For`).
    - After a week with no requests in Nest's Cloud Run log, and a separate yes
      from the owner: delete Nest as listed in the plan, step 8. Then rename what
      still carries its name (`VITE_NEST_API_URL`, `services/nest`).

## Later (roadmap, not scheduled)

- More AI providers in the page: OpenAI, Anthropic (needs the direct-browser
  header), OpenAI-compatible base URL (Groq, LM Studio, Ollama `/v1`), native
  Ollama. Settings keep connection type, base URL, model and key locally.
- Telemetry upload, opt-in and anonymised, and an eval set built from failing
  agent traces.
- A remote MCP server for web users, reaching their data through sync.
