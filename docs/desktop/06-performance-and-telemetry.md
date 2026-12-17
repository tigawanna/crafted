# Phase 6: Performance and telemetry (desktop)

**Status:** built 2026-12-17 on `feat/desktop`. Local only: nothing leaves
the machine. An opt-in upload is a later step ([Later](#later-opt-in-upload-and-evals)).

Why: agent tool calls fail on desktop and nobody can see which or why, and
the fans spin up during embedding runs. Both need numbers, kept long enough
to compare.

## What runs

- **Sampler** (`apps/desktop/internal/telemetry`, Go). Every 2 s it reads
  CPU and memory of the Go process **and its child processes**
  with gopsutil. On Linux, WebKitGTK runs the page in children
  (WebKitWebProcess, WebKitNetworkProcess), so chat streaming, TanStack DB
  queries and rendering count. On macOS WKWebView's processes belong to
  launchd, so only the Go process is counted there. CPU is a share of the
  whole machine (all cores = 100 %), split into app (Go) and page (WebView).
  Memory is PSS on Linux (`/proc/<pid>/smaps_rollup`): shared libraries
  such as libLLVM and WebKit's are mapped by all three processes, and RSS
  counted them in each (778 MB shown for ~575 MB used, 2026-12-17). Other
  platforms use RSS. The Go heap comes from `runtime/metrics`, which doesn't stop the world.
- **Minutes.** Each minute's samples become one row: median, p95 and max CPU,
  median and max memory.
- **Spikes.** A sample spikes when CPU is ≥ 25 % and ≥ 2× the median of the
  last 5 calm minutes, or memory is ≥ 1.5× and ≥ 200 MB over its median.
  A spike ends after 3 calm samples (or 2 minutes) and is stored with every
  **activity** seen during it.
- **Unclean exits.** While running, the app keeps `telemetry.db.running`,
  rewritten each minute with the time, CPU, memory and activities. A clean
  shutdown deletes it. If the next launch finds it, the app crashed or was
  killed; that is recorded as an `exit` spike at the last heartbeat with
  what was running (`internal/telemetry/crash.go`).
- **Activities.** `telemetry.Begin("name")` returns the end func; spikes list
  what was open or ended in the last 10 s. Marked today: an index pass
  (`embeddings: index (reason)`), a semantic search, Sync now, and each
  assistant run (`page: agent dashboard`, from the page through
  `BeginActivity`).
- **Agent run traces** (`packages/ai-chat/src/agent/trace`). A TanStack AI
  middleware records each `chat()` run: tool calls with arguments, result,
  error and duration, outcome, and the chat it started from trimmed to the
  first and last tenth of messages (each cut to 600 chars). Tool calls are
  read from TOOL_CALL_* chunks, not `onAfterToolCall`: the assistants' tools
  are client tools whose results arrive in the next run, and only the stream
  carries them. A call still waiting when a run ends carries over, so the
  next run reports its full duration. `output-error` and a returned
  `{ error }` both count as failures. The middleware is added only when the
  host registered a sink; the desktop does, the web doesn't.

### Why not OpenTelemetry (yet)

TanStack AI ships `otelMiddleware` (`@tanstack/ai/middlewares/otel`), but it
needs an OTel SDK and exporter in the page, and it records spans, not the
trimmed chat and per-tool rows we want to query. Wails has no metrics API;
its guide points at `pprof` and `runtime/trace` for profiling. The local
store here is small and ours; if the opt-in upload goes ahead, mapping these
rows to OTel spans then is straightforward.

## Where the data lives

| What                                                           | Where                                                                                                   |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Per-minute stats, spikes, agent run and tool-call summaries    | `$XDG_STATE_HOME/CraVfted/telemetry.db` (`~/.local/state/…`), schema in `internal/telemetry/schema.sql` |
| Full agent traces (one JSON object per line, one file per day) | `$XDG_STATE_HOME/CraVfted/agent-runs/YYYY-MM-DD.jsonl`                                                  |
| Settings (save history, save traces, retention)                | `$XDG_CONFIG_HOME/CraVfted/telemetry.json`                                                              |

`telemetry.db` is separate from the library (`local.db`): it describes this
install, survives sign-out and a library reset, and never syncs. Retention
defaults to 7 days (owner, 2026-12-17) and prunes hourly. With "Save
performance history" off, minutes and spikes stay in memory for the session.

Reading traces:

```bash
jq -c 'select(.toolCalls[]?.ok == false) | {agent, model, outcome, failed: [.toolCalls[] | select(.ok == false) | {tool, error}]}' ~/.local/state/CraVfted/agent-runs/*.jsonl
```

```bash
sqlite3 ~/.local/state/CraVfted/telemetry.db "SELECT tool, COUNT(*), SUM(ok = 0), AVG(duration_ms) FROM agent_tool_calls GROUP BY tool ORDER BY 3 DESC"
```

## UI

- **Off switch:** Settings → Performance → Performance data → "Performance
  monitor". Off, the sampler skips its process reads, the status bar readout
  hides and nothing is recorded; agent traces keep their own switch.
- **Status bar:** `CPU % · memory`, tooltip with the app/page split and
  what's running; click opens Settings → Performance.
- **Settings → Performance:** Live (10 minutes, stacked app/page CPU, memory),
  History (median and p95 per minute over 1 h / 24 h / 7 d, and a histogram
  of minutes by median CPU), Spikes, Assistant tools (calls, failures, avg and
  max duration, last error, and a button that opens the traces folder), and
  Performance data (the two save switches, retention, clear history).

## Embedding load (the fans)

Measured 2026-12-17 on an i5-8365U (4 cores, 8 threads) with EmbeddingGemma
2 270M, 40 documents of ~420 characters (`TestEmbeddingThreads` in
`internal/embeddings/threads_bench_test.go`; set
`CRAVFTED_EMBEDDING_BENCH_MODEL` to a bundle to rerun it):

| Run                         | docs/s | ms/doc | CPU ms/doc | Cores busy |
| --------------------------- | -----: | -----: | ---------: | ---------: |
| threads=1                   |   2.64 |    379 |        380 |       1.00 |
| threads=2                   |   4.58 |    219 |        433 |       1.98 |
| threads=4                   |   7.23 |    138 |        533 |       3.86 |
| threads=auto (what shipped) |   2.52 |    397 |        398 |       1.00 |
| auto, 2 callers at once     |   2.53 |    396 |        397 |       1.00 |
| auto, 4 callers at once     |   2.58 |    388 |        388 |       1.00 |

What it says:

- **Nothing fanned out.** LiteRT's default is one thread, and concurrent
  callers are serialised by the runtime's mutex (the indexer is one
  goroutine anyway). Sending more requests at once gains no throughput and
  adds no load on CPU: batching wins come from GPUs and servers that run
  requests together, which this runtime does not.
- **More threads trade heat for speed.** 2 threads: 1.7× faster for 14 %
  more CPU per document; 4 threads: 2.75× for 40 % more. Total heat for a
  pass goes up with threads, it just arrives sooner.
- **The fans** come from one core pinned at 100 % for the whole pass
  (2 000 rows ≈ 13 minutes), which keeps the CPU in turbo.

Change: background passes (startup, edits, the 14-day schedule, resume after
a pause) rest after each embed (`internal/embeddings/pacing.go`). Manual
passes (Re-index, a model switch or download) run flat out, because the user
is waiting on them. The rest depends on the CPU package temperature where
Linux exposes it (`coretemp` or `k10temp`): busy half the time below 80 °C,
a third up to 90 °C, a fifth above. macOS and Windows use the half-time
rule. LiteRT gets a quarter of the logical CPUs as threads (1–4,
`DefaultThreads` in `threads.go`; `CRAVFTED_EMBEDDING_THREADS` overrides), so
larger machines index faster. The count applies to searches too.

### Machine load (2026-12-17)

`TestEmbeddingMachineLoad` (`internal/embeddings/load_bench_test.go`, Linux)
embeds for 60 s per scenario after a cool-down and samples the whole machine
every second. Each worker has its own model instance, so workers really run
in parallel. Idle was 21 % CPU (other apps open), 47 °C, fan off. One run;
treat small differences as noise.

| Scenario                           | Rows/min | CPU ms/row | Machine % avg/max | Temp °C avg/max | Fan rpm avg/max | MHz avg |
| ---------------------------------- | -------: | ---------: | ----------------: | --------------: | --------------: | ------: |
| 1 worker, 1 thread (before pacing) |      157 |        385 |           19 / 53 |         98 / 99 |     3633 / 4731 |    3334 |
| 1 worker, 1 thread, paced (now)    |       85 |        360 |            9 / 21 |         76 / 99 |     3191 / 3610 |    2255 |
| 2 workers, 1 thread each           |      303 |        399 |           27 / 45 |         98 / 99 |     4261 / 4731 |    3038 |
| 2 workers, 1 thread each, paced    |      154 |        396 |           15 / 31 |         79 / 99 |     2932 / 3199 |    2231 |
| 1 worker, 2 threads                |      296 |        403 |           27 / 44 |         98 / 99 |     4014 / 4731 |    2953 |
| 4 workers, 1 thread each           |      486 |        498 |           53 / 74 |         96 / 99 |     4094 / 4720 |    2687 |

- Any unpaced run, even one core, holds the package at its 98–99 °C limit:
  this laptop is thermally limited, and one core in full turbo (3.3 GHz)
  is enough to get there.
- Workers and threads behave the same: 2 workers × 1 thread ≈ 1 worker × 2
  threads. Pinning work to cores would not change this; the OS already
  spreads busy threads across cores.
- Pacing is what cools: average temperature drops by about 20 °C and the clock
  falls out of turbo. 2 paced workers match the old single unpaced worker's
  speed (154 vs 157 rows/min) at 79 °C instead of 98 °C, with the fan about
  700 rpm lower. Bursts still touch 99 °C briefly.
- A second worker means a second model instance in memory (not measured here).

### Heat-paced default (2026-12-17, second run)

Same benchmark, 90 s per scenario, run back to back. Idle: 17 % CPU, 55 °C.

| Scenario                                       | Rows/min | Machine % avg/max | Temp °C avg/max | MHz avg |
| ---------------------------------------------- | -------: | ----------------: | --------------: | ------: |
| 1 worker, 1 thread, unpaced (old)              |      157 |           20 / 40 |         98 / 99 |    3327 |
| 1 worker, 1 thread, heat-paced                 |       38 |           16 / 43 |        83 / 100 |    2047 |
| 1 worker, 2 threads, heat-paced (default here) |       65 |           10 / 46 |        90 / 100 |    1271 |

- On this laptop the heat rule settles at its lowest duty: paced passes
  still warm the package past 90 °C, so it rests four times as long as it
  works. Machine CPU averages 10 % and the clock sits well below turbo;
  the price is speed (65 rows/min, about 30 minutes for 2 000 rows).
- Short bursts still reach 99–100 °C. Each embed briefly runs in turbo, and
  this chassis heats fast; only fewer or smaller bursts avoid that.
- Fan readings from `dell_smm` were 0 for the whole default run, which
  doesn't match the temperature: treat the fan column as unreliable.
- Temperatures differ by ±7 °C between runs of the same scenario (76 vs
  83 °C for one paced thread), so only large gaps mean anything.

### Cool-down switch

Settings → Embeddings → Index has **Cool down between embeds**, on by
default. It gates the rests above: off, background passes embed back to
back (faster, full load on the cores LiteRT uses). The choice lives in
`$XDG_CONFIG_HOME/CraVfted/embeddings-indexer.json` (`cooldown.go`) and the
indexer reads it before every rest, so it applies mid-pass. Manual
re-indexes never rest. Tangerine has the same switch on its Embeddings
page.

## Later: opt-in upload and evals

Not built. When the local data has shown what is worth sending:

1. A third switch, off by default: "Send anonymous performance and tool
   reports". Nothing is sent without it.
2. Anonymise before upload: drop `messages`, tool `args` and `result`; keep
   tool names, error text with ids and quoted user text scrubbed, durations,
   outcome, model, agent, app version and OS. Show the user one example of
   what would be sent.
3. Upload in daily batches to a Nest route; store apart from product data.
4. Turn the commonest failures into an eval set: each failing trace becomes
   a case (input messages, expected tool, expected arguments shape), run
   against prompt and tool changes before they ship.
