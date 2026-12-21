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

## Preview and render

```bash
npm install
npm run dev                                   # Remotion Studio
npx remotion render Promo out/cravfted-promo.mp4
```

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
