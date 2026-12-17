/**
 * Dev-only record of tool runs for the assistant's tool inspector: calls the
 * model asked for (timed by the instrumented `execute`) and runs started by
 * hand. Lives at module level so the chat hook, the inspector and the inline
 * timing badges all read the same list without threading props.
 */

export type ToolRunSource = "model" | "manual";

export type ToolRun = {
  /** The chat's tool call id for model calls; a local id for manual runs. */
  id: string;
  tool: string;
  source: ToolRunSource;
  startedAt: number;
  /** Undefined while the run is still going. */
  durationMs?: number;
  ok?: boolean;
  args: unknown;
  result?: unknown;
  error?: string;
  /** Length of the result as JSON: roughly what goes back into the model's context. */
  outputChars?: number;
};

const MAX_RUNS = 200;

let runs: ReadonlyArray<ToolRun> = [];
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeToolRuns({ listener }: { listener: () => void }) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getToolRuns(): ReadonlyArray<ToolRun> {
  return runs;
}

export function clearToolRuns() {
  runs = [];
  emit();
}

function jsonLength({ value }: { value: unknown }) {
  try {
    return JSON.stringify(value ?? null).length;
  } catch {
    return 0;
  }
}

/** Records the start; the returned function records the end. */
export function startToolRun({
  id,
  tool,
  source,
  args,
}: {
  id: string;
  tool: string;
  source: ToolRunSource;
  args: unknown;
}) {
  const startedAt = Date.now();
  const started = performance.now();
  runs = [{ id, tool, source, startedAt, args }, ...runs].slice(0, MAX_RUNS);
  emit();
  return function finish({ result, error }: { result?: unknown; error?: string }) {
    const done: ToolRun = {
      id,
      tool,
      source,
      startedAt,
      args,
      durationMs: Math.round(performance.now() - started),
      ok: error === undefined,
      result,
      error,
      outputChars: error === undefined ? jsonLength({ value: result }) : 0,
    };
    runs = runs.map((run) => (run.id === id && run.startedAt === startedAt ? done : run));
    emit();
    return done;
  };
}

export function errorText({ error }: { error: unknown }) {
  return error instanceof Error ? error.message : String(error);
}
