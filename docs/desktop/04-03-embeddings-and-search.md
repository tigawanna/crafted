# Phase 4.3: Embeddings and search (desktop)

**Status:** local embeddings and semantic search built (2026-12-15), on
**LiteRT**, not ONNX Runtime (owner, 2026-12-15). Not built yet: the
OpenRouter source, `search_documents` + FTS5 keyword search in Go, and index
generations. The `semantic_search` assistant tool landed 2026-12-17.
Replaces the earlier in-page proposal in 04-01.

## Built (2026-12-15)

Ported from Tangerine (`apps/wails-desktop/internal/embeddings`):

- **Runtime: LiteRT** through `vladimirvivien/litert-go`, which loads
  `libLiteRt` at run time through purego (no cgo). The library is downloaded
  on first use into litert-go's shared cache (`~/.cache/litert-go`).
  ONNX Runtime (section 1 below) is dropped.
- **Models:** the EmbeddingGemma 2 `.litertlm` bundles on Hugging Face
  (270M text, 440M text+vision, 740M), downloaded on demand into the
  **shared models folder** (below). All three share one text tower, so
  their vectors share one space, and switching between them keeps the index. The active choice is in
  `$XDG_CONFIG_HOME/CraVfted/embeddings.json`. `CRAVFTED_EMBEDDING_MODEL`
  adds a custom bundle or `.tflite` for development.
- **Go:** `internal/embeddings`: `EmbeddingModelManager` (catalog, download,
  delete, active model), `EmbeddingGemmaModel` (SentencePiece tokenizer,
  FlatBuffer parsing, embedder + text encoder), `Indexer` (one goroutine)
  and `Service`, the only type bound to the WebView.
- **Vectors:** cut to **256 dims** (Matryoshka) and re-normalized, in
  `store_embedding_chunks` as float32 blobs. Rows are embedded as
  `title: <title> | text: <other fields>` (`documentPrefix`, EmbeddingGemma's
  document format; a single-field collection gets `title: none`).
- **Chunks:** a row longer than the 512-token window is split into
  overlapping chunks (`chunk.go`, the same `splitText` as Tangerine; about
  64 tokens of overlap), each with the title prefix in front, and each
  embedded on its own. Search ranks a row by its closest chunk
  (`min(vec_distance_cosine) … GROUP BY row_key` in `store.Similar`), so a
  row shows once. Before chunking, the end of a long job description or
  cover letter was cut off and could not be found.
- **State:** `store_embedding_state` (`local.sql`) records each row's model
  and content hash, so only changed rows are re-embedded; the model key is
  `embeddinggemma-2@256+doc2` (`Dims` and `DocFormat` in `dims.go`). All of
  a row's chunks are written in one transaction with its state.
- **Shared search spec:** `Dims`, `DocFormat` and the `MaxDistance` cut-off
  (0.45 cosine distance: semantic hits further away are dropped) are the
  same in Tangerine (`internal/repoingest/search_settings.go`) and are
  measured in `local-rag-evals` (SPEC.md, RESULTS.md). Change them in both
  apps together. The search query goes to SQLite as a float32 blob, not
  JSON, like Tangerine's.
- **When:** on change (`store.OnChange`, debounced 2 s), a full re-index every
  14 days (`embeddings-index.json`), on **Re-index now**, and after switching
  models. Each pass skips rows whose hash and model match.
- **Shared models folder** (`internal/embeddings/shared_models.go`):
  `os.UserCacheDir()/litert-models` (`~/.cache/litert-models` on Linux),
  the same for every app that follows the convention (Tangerine too), so a
  model downloads once per machine. Bundles sit at the top, the extracted
  `.tflite` files in a folder named after the bundle, and
  `apps/<App>.json` records each app's active model, which the delete
  confirmation uses to warn "Tangerine also uses it". Every write goes
  through a private `.part` file and an atomic rename, so two apps can
  download the same model at once. On start, `AdoptModels` moves models
  from the old per-app folder in. A model another app downloads while this
  one runs is picked up on the next embed (`activeRuntime`).
- **Settings → Embeddings** (desktop category), three tabs in the URL hash:
  **Models** (size, show in folder, delete with confirmation, a switch for
  the active one, inline download progress), **Index** (per-collection
  coverage, last and next full run, **Re-index**, **Rebuild from scratch**)
  and **Activity** (what runs now, the indexer's recent passes:
  `IndexHistory`, in memory, last 30).
- **Background work in the status bar:** model downloads and index passes
  show as one item while they run (nothing when idle); clicking lists them
  with progress and links to Activity (`modules/background-tasks`).
- **Stop and pause:** the status bar popover and the Activity tab share
  `IndexingControls`. Stop cancels the pass in flight (`Indexer.Cancel`);
  Pause holds indexing for 15 min to 4 h (capped at 8 h in Go), shows in the
  status bar while on, and ends with one catch-up pass over everything, so
  no edit made meanwhile is skipped (`indexer_control.go`). A download has
  its own cancel (`CancelDownload`), and "Stop all" stops both.
- **Embeddings page and settings:** Embeddings is its own sidebar item
  (`/embeddings?tab=models|activity`). Activity shows what runs now,
  CPU/RAM/GPU widgets (`telemetry.Machine`), the on/off switch, cool-down
  and Balanced/Turbo cores, coverage and recent passes. Settings →
  Embeddings holds only the switch, model picker and speed controls.
  `EmbeddingSettings{Enabled, CoolDown, Cores}` live in
  `embeddings-indexer.json`; off cancels the pass in flight and search
  returns no semantic hits. Turbo uses every CPU thread (applied by
  reopening the model); under heavy load `throttle.go` adds rest between
  embeds but never lowers the thread count.
- **Search: the Ctrl+K palette** (title bar, any page; `shell/palette`).
  Keyword hits from the AppDb appear as you type; 250 ms after typing
  stops, Go embeds the query and the semantic hits are merged by reciprocal
  rank fusion (`modules/global-search/hybrid-rank.ts`), with a spinner in
  the input meanwhile. `>` (or Ctrl+Shift+P) switches it to commands. Hits link to a detail page or to a list
  with `open=<id>` (`useOpenRow` in `packages/ui/src/library/open-row`, used by
  every list-only library page, web included); application answers, edited
  inline, link with `q=<question>`.
- **Measured** (270M, Linux desktop CPU): each embed runs the shortest
  encoder signature (128, 256 or 512 tokens) its text fits; the input mask
  makes the result identical to the padded 512 run (cosine 1.000000,
  `TestRealModelShortEncoderMatchesLong`). A query went from 2.35 s to
  0.57 s, and a first index from about 1.9 s to 0.7 s per row. The SQL side
  is a few milliseconds.

Goal: the user types what they remember ("the talk about offline sync") and
gets every matching row (talks, projects, jobs, résumés…), and one click
opens that row. Embeddings make it search by meaning; keyword search is the
fallback and what web gets.

## Owner decisions (2026-12-13)

These answer the open questions further down; where a section below still
says "owner question", this list wins.

- **Models (picker, not a fixed default):** EmbeddingGemma 2 LiteRT bundles
  (see Built), with the smallest preselected. (Was: every ONNX build.) "Good enough" recall beats perfect: a 100–200 MB
  model is better than keyword search alone. Several models may be installed
  at once; the page shows each one's path and size on disk so the user can
  delete the ones they don't want.
- **EmbeddingGemma 2:** offered as LiteRT-LM bundles.
- **Own settings page:** Settings → Embeddings is desktop-only and separate
  from the general settings; it shows the installed models (LiteRT runtime).
- **Remote embeddings:** the Go worker may read the OpenRouter key from the
  local settings row, only when the user picks the OpenRouter source. Remote
  uses the same EmbeddingGemma model as local, so switching sources needs no
  re-embed. If EmbeddingGemma isn't in `GET /api/v1/embeddings/models`, the
  remote source is off.
- **Queue:** the owner meant [liustack/sqlite](https://github.com/liustack/sqlite#background-jobs-in-your-sqlite-file)
  ("FluStack"). Since 2026-12-15 liustack is the store's driver (decision
  D5a in [03](03-local-persistence.md)), so its `queue` package runs in the
  same `local.db` and replaces the hand-written `embedding_jobs` table below.
- **Vector size (delegated): 256 dims.** A personal library is thousands of
  rows at most and search is for recall, so a third of the disk and faster
  scans outweigh the small quality cost. `dims` is stored per vector, so this
  can change later with a re-index.
- **Re-index (delegated): every 14 days**, plus on change and a button. The
  same model on the same text gives the same vectors, so it mostly repairs.
- **`open=<id>`: yes.** Rows with a detail route link to it. List-only pages
  get an `open=<id>` param that opens the row's sheet (or scrolls it into
  view); opening a row by hand sets it and closing clears it, so search only
  has to build the URL.

## The shape

```text
 writes (Apply, sync pulls) ──► search_documents ──► embedding_jobs (queue)
                                  (one row per                │
                                   searchable entity)         ▼
                                                     worker goroutine (Go)
                                                     ├─ local: LiteRT + EmbeddingGemma
                                                     └─ remote: OpenRouter /embeddings
                                                              │
 search bar ──► SearchService (Go) ──► FTS / keyword hits ────┤──► Wails events ──► dropdown
                                   └─► query vector ─► store_embedding_chunks (active generation)
```

Everything runs in Go next to the store's SQLite database (liustack). Nothing here syncs: it is
all derived from rows each device already has (CLAUDE.md: derived data stays
in local tables outside the event log).

## 1. Two embedding sources

The user picks one on the Embeddings settings page: **Local**, **OpenRouter**
or **Off**.

### ~~Local: ONNX Runtime + EmbeddingGemma~~ (superseded by LiteRT, see Built)

- **Binding:** [`yalue/onnxruntime_go`](https://github.com/yalue/onnxruntime_go).
  It opens the ONNX Runtime shared library at run time
  (`SetSharedLibraryPath` before `InitializeEnvironment`), so the runtime is
  **not bundled** with the app. It needs cgo; the Wails build already uses cgo
  on Linux and macOS, and only the binding needs it (the store stays cgo-free).
- **Runtime download:** the official `microsoft/onnxruntime` GitHub release
  archive for the OS and architecture, pinned to the version the binding's
  headers target, checked against a pinned sha256, unpacked into
  `<app data>/onnxruntime/<version>/`. The app never loads a library it
  didn't verify.
- **Models:** EmbeddingGemma (300M, text) has ONNX builds in
  `onnx-community/embeddinggemma-300m-ONNX` in fp32, q8 and q4 (fp16 is not
  supported). Reported quality: q8 68.13 and q4 67.91 against 68.36 at full
  precision (MTEB English v2, 768 dims). EmbeddingGemma 2 is 740M and
  multimodal; offer it only if an ONNX build exists and the owner wants it
  (question in start-from-here). We only need text.
- **Downloads:** files come straight from Hugging Face
  (`https://huggingface.co/<repo>/resolve/<revision>/<file>`), pinned to a
  revision. Progress comes from `Content-Length` and a counting writer, sent
  as a Wails event about four times a second. Each file goes to `<file>.part`
  first; a restart resumes with an HTTP `Range` request, and only a
  checksum-verified file is renamed into place. HF's tree API gives each LFS
  file's size and sha256.
- **Tokenizer:** EmbeddingGemma uses Gemma's tokenizer (`tokenizer.json`).
  Go needs a tokenizer that reads it. Candidates: `sugarme/tokenizer` (pure
  Go) or `daulet/tokenizers` (Rust via cgo, a second native library). This is
  the riskiest part, so it is spike 1.
- **Prompts:** EmbeddingGemma expects task prefixes: documents as
  `title: <title> | text: <body>`, queries as
  `task: search result | query: <text>`. They live with the model entry, so
  another model can use its own.
- **Vector size:** 768 dims, or cut to 512/256/128 (Matryoshka). A smaller
  vector is smaller on disk and faster to scan, at a small quality cost.
  That's an owner question; the store already keeps `dims` per vector.

### Remote: OpenRouter

- `POST https://openrouter.ai/api/v1/embeddings` with the user's existing key.
  The settings page shows a short list we choose, checked against
  `GET /api/v1/embeddings/models`.
- The key already lives in the local `settings` row inside the Go store, so
  the Go worker can read it there; it never leaves the device except to
  OpenRouter, as chat does today. Owner to confirm.

## 2. Settings → Embeddings page

Desktop route `/settings/embeddings`; web shows the page with "desktop only".

1. **Source:** Local, OpenRouter or Off.
2. **Runtime** (Local only): status (not installed, downloading, ready,
   failed), version, folder (with "open folder"), and the actions **Install**,
   **Reload** (re-verify and re-initialize) and **Delete**. Shows progress
   while downloading.
3. **Models** (Local only): one row per model and quantization, with size,
   quality note and state, and the actions **Download** (with progress),
   **Use** and **Delete**. On a fresh install there are none; the user picks
   one.
4. **OpenRouter models** (OpenRouter only): the short list, with one picked.
5. **Collections:** a toggle per searchable collection, the count embedded
   with the active model (such as "Experiences 10/40"), and the actions
   **Embed missing**, **Re-embed** and **Delete embeddings**.
6. **Jobs:** running, queued and failed jobs, with retry and cancel.
7. **Re-index:** the interval, the last run, and **Re-index now**.

Counts and job states come from named dbx reads (CLAUDE.md: concrete reads
use dbx and generated structs) and are pushed on a Wails event when a batch
lands, so the page updates without polling.

## 3. Data (desktop-only tables in `store/tables/local.sql`)

Each statement is `IF NOT EXISTS`, since `local.sql` runs on every start.

- **`search_documents`**: one row per searchable entity.
  - Columns: `collection_id`, `row_key`, `title`, `body`, `route`,
    `content_hash`, `updated_at`; key (`collection_id`, `row_key`).
  - One row → text function per collection, in Go. Keyword search and
    embeddings both read this table, so they always agree on what a row
    "says".
  - `route` is the path the search hit opens.
- **`embedding_generations`**: one row per index build.
  - Columns: `id`, `source`, `model`, `dims`, `prompt_version`, `state`
    (`building`, `active`, `retired`), `created_at`, `finished_at`.
  - Exactly one generation is `active`.
- **`store_embeddings`**: gains `generation_id` and `content_hash`; the key
  becomes (`generation_id`, `collection_id`, `row_key`). A vector is current
  when its generation is active and its hash matches the document's.
- **The queue: liustack's `queue` package** (`queue.New(ctx, pool,
  "embeddings")`), not a table of our own. It keeps its messages in
  `local.db`, so it needs no `local.sql` entry.
  - Message kinds: `embed_rows`, `catch_up`, `reindex`, `delete_collection`,
    `download_model`; the body is JSON.
  - **Publish:** `PublishTx` in the same transaction as the document change,
    so a crash can't leave one without the other.
  - **Consume:** a handler that returns an error (or panics) gets the
    message again later; one still running when the app quits is handed out
    again on the next start, which is what makes the queue durable.
  - **Clean-up:** the package deletes dead messages itself (7 days
    undelivered, then 30 days). The page lists failures from it.
  - Tangerine's `internal/worker` runs jobs on this package; copy its
    lifecycle, not its tables (its package comment still says Turso, which
    is out of date).
- **Why one database, not a sidecar queue:** one transaction covers the job
  and the document change. A second SQLite file (or a broker library) would
  lose that, and one user's queue is tiny.

## 4. When work is queued

- **On every write.** After `Apply` (local edits and sync pulls alike),
  searchable collections upsert their `search_documents` row. If
  `content_hash` changed, an `embed_rows` job is queued **in the same
  transaction**, so closing the app right after a create loses nothing: the
  job is on disk. Deletes remove the document and its vectors.
- **On start:** a `catch_up` job runs one anti-join: documents with no vector
  in the active generation, or one with an old hash. This covers every row,
  not only the last 100, and costs one query. It also covers rows written by
  an older app version, or while the source was Off.
- **Re-index** (scheduled, default every 14 days, plus a button and every
  model or source change):
  1. Create a `building` generation and embed every document into it in
     the background. Search keeps using the active one.
  2. When it's complete, one transaction marks it `active` and the old one
     `retired`; search switches on its next query.
  3. A clean-up job deletes the retired generation's vectors.
  - Note: the same model on the same text gives the same vectors, so a
    scheduled re-index mostly matters after a model, prompt or text-function
    change. It's kept because the owner asked for it, and it also repairs
    anything the hash check missed.

## 5. Worker

- **Lifecycle.** One goroutine, started in the embeddings service's
  `ServiceStartup` with a context and stopped in `ServiceShutdown` by
  cancelling that context; a `sync.WaitGroup` lets shutdown wait for the
  current batch to stop.
- **Batches.** It claims one job at a time and embeds 16–32 documents per
  call. Each batch writes its vectors in one transaction.
- **Local runtime:** one ONNX session, created when needed and closed after
  idle time, so the model's memory isn't held all day.
- **OpenRouter:** on 429 it backs off and puts the job back with `run_after`
  set. It never spins.
- **Progress:** a Wails event (`embeddings:progress`) feeds the settings page
  and a small status chip.

## 6. Search

- **Go side.** `SearchService.Search(query, searchId)` returns at once.
  Results arrive as Wails events (`search:results` carrying `searchId`,
  `source` and `hits`):
  1. Keyword hits first (fast).
  2. Semantic hits when the query vector is ready.
  3. A final event once both are in.
  - Each new search cancels the previous one's context, so fast typing never
    piles up work. The page ignores events for an old `searchId`.
  - Hits are only references: collection, row key, title, a snippet, the
    route and a score. Rows are not copied through the collections.
- **Keyword search:** FTS5 over `search_documents`. liustack builds FTS5 in,
  so this needs nothing extra (it answered spike 2).
- **Merging:** rank-fuse keyword and semantic hits, then group them by
  collection in the dropdown.
- **UI:** a search bar on the dashboard landing page, also on Ctrl/Cmd+K.
  - The dropdown shows the hits grouped by collection; each hit is a link.
  - When embeddings are ready, the placeholder becomes "Search in natural
    language…".
- **Opening the exact row.** Jobs, experiences, résumés, cover letters and
  skills have detail routes. The other library pages (talks, projects,
  notes…) only have lists, so they get an `open=<id>` search param that opens
  that row's edit sheet. Owner question: is that OK?
- **Assistant:** a `semantic_search` tool on the same Go read, for the
  dashboard assistant and later MCP (05). The tool passes its collections
  to `Service.Search`, which filters before its limit (a filter after a
  global top 30 lost every row of a small collection). Built 2026-12-17: the definition
  is in `packages/isomorphic/src/agentic/definitions/semantic-search-definitions.ts`
  and sits in every page pack that has `query_collection`. The client tool
  (`packages/ai-chat/src/tools/semantic-search/`) scores rows by query words
  in the page's AppDb (any word counts, stop words dropped) and fuses them by
  RRF with the meaning hits of a registered provider. The desktop registers
  one over `Service.Search` (`modules/embeddings/semantic-search-provider.ts`).
  Without a provider (web) or a ready model, it answers from words and says
  so in `note`. Results are ids and titles; the model reads rows with
  `query_collection`.
- **Web:** keyword search over the collections it already has, with no
  embeddings. The search bar is shared and asks its host for the results.

## Order of work

Each step ends with Go tests (`go test -race`) or a frontend test.

Done (2026-12-15), not always as first planned:

- ~~1. Spike: tokenizer + ONNX.~~ LiteRT instead, with a pure-Go
  SentencePiece tokenizer (see Built).
- ~~2. Spike: FTS5 on tursogo.~~ liustack has FTS5 built in; not used yet.
- ~~3. Keyword search and the search bar.~~ Keyword hits come from the
  AppDb (`useLibrarySearch`, ilike across fields) in the Ctrl+K palette; no
  `search_documents` table was needed.
- ~~4. The worker.~~ One indexer goroutine (`indexer.go`) instead of the
  queue, with stop and pause (`indexer_control.go`).
- ~~6. Runtime and model managers.~~ ~~7. Settings → Embeddings page.~~
- 8, first half: semantic search merged into the palette (RRF) and the
  `open=<id>` params.
- ~~6. The assistant's `semantic_search` tool~~ (2026-12-17, see Assistant
  above).

Left:

5. OpenRouter source (no downloads), then generations and the hot swap.
6. Show the licence link before a model download (Risks below).
7. Build and run on macOS and Windows (Risks below).

## Risks

- **Native code:** the runtime version must match the binding. macOS may
  quarantine a downloaded `.dylib` (Gatekeeper) and Windows can be picky
  about DLL search paths. All three need a check before calling it done.
- **Tokenizer** (spike 1).
- **Disk and memory:** model sizes per quantization aren't recorded yet;
  read them from HF's tree API before showing the list.
- **Licence:** EmbeddingGemma 1 ships under the Gemma terms;
  EmbeddingGemma 2 is Apache 2.0. Show the licence link before download.

Sources: [EmbeddingGemma ONNX](https://huggingface.co/onnx-community/embeddinggemma-300m-ONNX),
[onnxruntime_go](https://github.com/yalue/onnxruntime_go),
[OpenRouter embeddings](https://openrouter.ai/docs/features/embeddings),
[EmbeddingGemma 2 coverage](https://www.fonearena.com/blog/494313/google-embeddinggemma-2.html).
