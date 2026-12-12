# Help centre content

Everything the desktop Help pages show comes from the data files here.
Edit the text freely; the pages re-render from it.

- `guides/*.ts` — one guide per file. Copy an existing one to add a guide,
  then add it to `HELP_GUIDES` in `index.ts` (that list sets the order).
- `faq.ts` — questions and answers on the Help page. `guide` links an answer
  to a guide by its slug.
- `index.ts` — guide order and the "Start here" list (`QUICK_STARTS` points at
  a guide slug and the index of one of its workflows).

Keep a guide's `slug` stable once shipped: it is the URL (`/help/<slug>`).
These are starter guides; they are deliberately short.
