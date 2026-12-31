---
name: promo-video
description: >-
  Edit and render CraVfted's existing Remotion promos in
  marketing/remotion-promo (the web cut `Promo` and the desktop cut
  `DesktopPromo`). Use when changing their copy, timing, scenes or
  screenshots, or re-rendering the MP4s. To make a new promo from scratch use
  app-promo-video. Do not use for the product landing page or dashboard UI.
---

# Promo video

`marketing/remotion-promo/` is a standalone npm project, not a pnpm workspace
member. Its `README.md` is the full reference, including how to recapture the
screenshots safely; read it before touching `capture/`. Motion, type and demo
data rules are in `app-promo-video`.

| Composition    | Length | Rendered copy                      |
| -------------- | ------ | ---------------------------------- |
| `Promo`        | 60 s   | `media/cravfted-promo.mp4`         |
| `DesktopPromo` | 55 s   | `media/cravfted-desktop-promo.mp4` |

Both are 1920×1080, 30 fps and silent. The root `README.md` links to
`media/cravfted-promo.mp4` and `media/preview.gif`.

## Preview and render

```bash
cd marketing/remotion-promo
npm install
npm run dev
npm run lint
npx remotion render Promo out/cravfted-promo.mp4
npx remotion render DesktopPromo out/cravfted-desktop-promo.mp4
```

Renders go to `out/`. Copy one into `media/` only when it replaces the
published cut.

## What to edit

| Change                        | `Promo`           | `DesktopPromo`                 |
| ----------------------------- | ----------------- | ------------------------------ |
| Scene order, length           | `src/Promo.tsx`   | `src/desktop/DesktopPromo.tsx` |
| One scene                     | `src/scenes/`     | `src/desktop/scenes/`          |
| Sample strings                | `src/data.ts`     | `src/desktop/data.ts`          |
| Colors and fonts              | `src/theme.ts`    | `src/theme.ts`                 |
| Screenshot zoom, ring, cursor | `src/zoom.tsx`    | `src/zoom.tsx`                 |
| Screenshots                   | `public/screens/` | `public/screens/desktop/`      |

Overlay positions are measured on the 1440×900 captures, so recheck them after
recapturing.
