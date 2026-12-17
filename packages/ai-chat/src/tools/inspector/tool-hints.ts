/**
 * Simple heuristics for tuning a tool: what in its description, schema or
 * recorded runs is likely to confuse the model or cost it time and tokens.
 * Thresholds are rough on purpose; the inspector shows them as suggestions.
 */
import { fieldType, schemaFields } from "./schema-fields.ts";
import type { InspectedTool } from "./tool-info.ts";
import type { ToolRun } from "./trace-store.ts";

export type ToolHint = { level: "warn" | "info"; message: string };

const SHORT_DESCRIPTION = 60;
const LONG_DESCRIPTION = 1200;
const SHORT_FIRST_SENTENCE = 40;
const LARGE_SCHEMA_CHARS = 3000;
const SLOW_MS = 1000;
const VERY_SLOW_MS = 3000;
const LARGE_OUTPUT_CHARS = 8000;

function firstSentence({ text }: { text: string }) {
  const match = /^.*?[.!?](\s|$)/s.exec(text.trim());
  return (match?.[0] ?? text).trim();
}

function names({ paths }: { paths: string[] }) {
  const shown = paths.slice(0, 4).join(", ");
  return paths.length > 4 ? `${shown} +${paths.length - 4}` : shown;
}

export function descriptionHints({ tool }: { tool: InspectedTool }): ToolHint[] {
  const hints: ToolHint[] = [];
  const text = tool.description.trim();
  if (text.length < SHORT_DESCRIPTION) {
    hints.push({
      level: "warn",
      message: `Description is ${text.length} chars: say when to use it, when not to, and what it returns.`,
    });
  }
  if (text.length > LONG_DESCRIPTION) {
    hints.push({
      level: "info",
      message: `Description is ${text.length} chars and is sent on every model call; trim what the schema already says.`,
    });
  }
  if (tool.lazy && firstSentence({ text }).length < SHORT_FIRST_SENTENCE) {
    hints.push({
      level: "warn",
      message:
        "Lazy tool: the model sees only the first sentence until it discovers it, and that sentence is short.",
    });
  }
  if (tool.outputSchema && !/return/i.test(text)) {
    hints.push({ level: "info", message: "Description does not say what the tool returns." });
  }
  return hints;
}

export function schemaHints({ tool }: { tool: InspectedTool }): ToolHint[] {
  const hints: ToolHint[] = [];
  const fields = schemaFields({ schema: tool.inputSchema });
  if (!tool.inputSchema) hints.push({ level: "warn", message: "No input schema." });
  // A described container (say, a whole résumé document) covers what is inside it.
  const documented = new Set(
    fields.filter((field) => field.schema.description?.trim()).map((field) => field.path),
  );
  const coveredByParent = (path: string) =>
    [...documented].some(
      (parent) => path.startsWith(`${parent}.`) || path.startsWith(`${parent}[]`),
    );
  const undocumented = fields.filter(
    (field) => !documented.has(field.path) && !coveredByParent(field.path),
  );
  if (undocumented.length > 0) {
    hints.push({
      level: "warn",
      message: `${undocumented.length} of ${fields.length} fields have no description the model can see (${names({ paths: undocumented.map((field) => field.path) })}). JSDoc comments do not reach it; use .describe().`,
    });
  }
  const looseStrings = fields.filter((field) => {
    const s = field.schema;
    return fieldType({ field }) === "string" && !s.enum && !s.maxLength && !s.pattern && !s.format;
  });
  if (looseStrings.length > 0) {
    hints.push({
      level: "info",
      message: `Free-form strings with no enum, max length or format: ${names({ paths: looseStrings.map((field) => field.path) })}.`,
    });
  }
  const unboundedNumbers = fields.filter((field) => {
    const type = fieldType({ field });
    const s = field.schema;
    const isNumber = type === "number" || type === "integer";
    return isNumber && s.minimum === undefined && s.maximum === undefined && !s.enum;
  });
  if (unboundedNumbers.length > 0) {
    hints.push({
      level: "info",
      message: `Numbers with no range: ${names({ paths: unboundedNumbers.map((field) => field.path) })}.`,
    });
  }
  const unboundedArrays = fields.filter(
    (field) => fieldType({ field }) === "array" && field.schema.maxItems === undefined,
  );
  if (unboundedArrays.length > 0) {
    hints.push({
      level: "info",
      message: `Arrays with no maxItems: ${names({ paths: unboundedArrays.map((field) => field.path) })}.`,
    });
  }
  const schemaChars = JSON.stringify(tool.inputSchema ?? {}).length;
  if (schemaChars > LARGE_SCHEMA_CHARS) {
    hints.push({
      level: "info",
      message: tool.lazy
        ? `Input schema is ${schemaChars} chars of JSON, sent once the model discovers this lazy tool.`
        : `Input schema is ${schemaChars} chars of JSON, sent with every model call.`,
    });
  }
  if (!tool.outputSchema) hints.push({ level: "info", message: "No output schema." });
  if (!tool.readOnly && !tool.needsApproval) {
    hints.push({
      level: "info",
      message: "Not marked read-only (readOnlyHint) and runs without approval.",
    });
  }
  return hints;
}

export function runHints({ runs }: { runs: ReadonlyArray<ToolRun> }): ToolHint[] {
  const done = runs.filter((run) => run.durationMs !== undefined);
  if (done.length === 0) return [];
  const hints: ToolHint[] = [];
  const slowest = Math.max(...done.map((run) => run.durationMs ?? 0));
  if (slowest > SLOW_MS) {
    hints.push({
      level: slowest > VERY_SLOW_MS ? "warn" : "info",
      message: `Slow: the slowest of ${done.length} runs took ${slowest} ms.`,
    });
  }
  const largest = Math.max(...done.map((run) => run.outputChars ?? 0));
  if (largest > LARGE_OUTPUT_CHARS) {
    hints.push({
      level: "warn",
      message: `Large output: up to ${largest} chars (~${Math.round(largest / 4)} tokens) back into the context. Page, trim fields or summarise.`,
    });
  }
  const failed = done.filter((run) => !run.ok);
  if (failed.length > 0) {
    const modelFailed = failed.filter((run) => run.source === "model").length;
    hints.push({
      level: "warn",
      message: `${failed.length} of ${done.length} runs failed (${modelFailed} from the model). Last: ${failed[0]?.error ?? ""}`,
    });
  }
  return hints;
}

export function toolHints({
  tool,
  runs,
}: {
  tool: InspectedTool;
  runs: ReadonlyArray<ToolRun>;
}): ToolHint[] {
  return [...runHints({ runs }), ...descriptionHints({ tool }), ...schemaHints({ tool })];
}
