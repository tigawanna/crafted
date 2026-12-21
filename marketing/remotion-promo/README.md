# CraVfted promo (Remotion)

A 60-second, 1920×1080, 30 fps, silent product video built with
[Remotion](https://www.remotion.dev). It sits beside the older HTML/GSAP cut in
`../cravfted-promo/` and does not replace it. It is a standalone npm project,
not a pnpm workspace member.

The story follows one fictional résumé (Amara Okafor, in
`capture/resume-docs.mjs`) through the app: the JSON splitting into library
records, the Prompt tab's "Open in ChatGPT / Claude / Gemini / DeepSeek"
buttons, the LLM's reply as a diff, the Review import dialog catching `NodeJS`
against `Node.js`, the built-in assistant, the PDF export, and the desktop app
working offline before Managed sync carries the edits across. Every screen in
`public/screens/` is a real capture of the local dev app.

A second composition, `DesktopPromo` (55 seconds), sells the desktop app: the
library in one local SQLite file, Ctrl+K search by meaning on device,
EmbeddingGemma on the Embeddings page, an agent saving a job and a tailored
résumé over MCP, the outbox while signed out, and a carousel of desktop
screens. Its sources are in `src/desktop/`; see "Desktop cut" below.

## Preview and render

```bash
npm install
npm run dev                                   # Remotion Studio
npx remotion render Promo out/cravfted-promo.mp4
npx remotion render DesktopPromo out/cravfted-desktop-promo.mp4
```

Rendered copies live in `media/`.

## Where things are

- `src/Promo.tsx`: scene order, lengths and transitions.
- `src/scenes/`: one file per scene.
- `src/zoom.tsx`: screenshot zoom, rings and cursor drawn in screenshot pixels.
- `src/data.ts`: file names for the opening, the JSON sections and the diff.
- `src/theme.ts`: dark DaisyUI colors and DM Sans / DM Serif Display / DM Mono.

## Refresh the screenshots

The captures come from a throwaway account on the Firebase Auth Emulator, never
the live project. Start the emulator and the web app pointed at it:

```bash
firebase emulators:start --only auth --project test-firebase --config firebase.e2e.json
VITE_FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9199 VITE_FIREBASE_PROJECT_ID=test-firebase \
  VITE_CREDITS_ENABLED=false pnpm --dir apps/web exec vp dev --port 3040
```

Then, from this folder, `node capture/capture.mjs`. It signs up, verifies the
address and marks the account as on the waitlist through the emulator (so
neither banner shows), imports the base résumé and then the tailored one, and
writes 14 PNGs to `public/screens/`. It also clicks "Open in Claude" and logs
the link it opens (`claude.ai/new?q=…`); the chat sites themselves are never
loaded. The video uses `dashboard`, `prompt-pasted`, `import-review`,
`preview-pdf`, `experiences`, `skills`, `ai` and `resumes`; delete the rest.

`desktop-prompt` comes from the desktop app's browser preview, which runs on
its seeded in-memory sample library: run `pnpm desktop:ui`, then
`node capture/desktop.mjs` (it also writes `desktop-resumes`, which the video
does not use). Nest is not needed; the console shows refused requests to
`:5040`, which do not affect the screens.

Overlay positions in `src/scenes/Prompt.tsx`, `Review.tsx` and `Assistant.tsx` are
measured on the 1440×900 captures. Recheck them if the UI moves.

## Desktop cut

`src/desktop/DesktopPromo.tsx` holds the scene order and lengths,
`src/desktop/scenes/` one file per scene, `src/desktop/parts.tsx` the key cap
and database drawing, and `src/desktop/data.ts` the strings, read from
`src/desktop/agent-calls.json` (the real MCP calls and what the app returned).

The screens in `public/screens/desktop/` are the real desktop app (Go store,
LiteRT embeddings, MCP server), not the browser preview's memory database. The
app is built in Wails server mode and driven by headless Chromium, on a
throwaway library in its own XDG folders, signed out, with no D-Bus so the OS
keychain (and any real sign-in) is out of reach:

```bash
# from apps/desktop, after `pnpm --filter @repo/desktop build`
go build -tags server -buildvcs=false -o /tmp/cravfted-server .
D=$(mktemp -d); mkdir -p "$D/cache/litert-models"
# Reuse the downloaded model and LiteRT library without writing to the shared folder.
ln -s ~/.cache/litert-go "$D/cache/litert-go"
ln -s ~/.cache/litert-models/embeddinggemma-2-text-270m* "$D/cache/litert-models/"
env -u GNOME_KEYRING_CONTROL -u SSH_AUTH_SOCK DBUS_SESSION_BUS_ADDRESS=unix:path=/nonexistent \
  XDG_DATA_HOME=$D/data XDG_CONFIG_HOME=$D/config XDG_STATE_HOME=$D/state XDG_CACHE_HOME=$D/cache \
  CRAVFTED_MCP=1 CRAVFTED_MCP_PORT=47899 WAILS_SERVER_HOST=127.0.0.1 WAILS_SERVER_PORT=8399 \
  /tmp/cravfted-server
```

Then, from this folder:

```bash
node --input-type=module -e 'import { connect, callTool } from "./capture/desktop-app/mcp-client.mjs";
import { libraryOps } from "./capture/desktop-app/library.mjs";
await connect(); await callTool({ name: "write_rows", args: { ops: libraryOps } });'
node capture/desktop-app/agent.mjs     # save_job, semantic_search, save_resume → agent-calls.json
node capture/desktop-app/capture.mjs   # 9 PNGs into public/screens/desktop
```

The library is the same fictional Amara Okafor, written over MCP because the
signed-out desktop UI will not create a résumé. `capture.mjs` sets the
`window._wails.environment` the WebView would inject, so the page uses the Go
store over HTTP; server mode has no deep-link fallback, so it moves through the
sidebar. Overlay positions in `src/desktop/scenes/` are measured on the
1440×900 captures.
