/**
 * Runs one tool by hand from the inspector: parses the JSON, validates it
 * against the tool's input schema as the chat would, calls the page-side
 * `execute` with the live tool context, and records the run.
 */
import { validateWithStandardSchema } from "@tanstack/ai";
import { INSPECTOR_RUN_FLAG } from "./instrument.ts";
import type { InspectedTool } from "./tool-info.ts";
import { errorText, startToolRun, type ToolRun } from "./trace-store.ts";

let manualCount = 0;

function parseJson({ text }: { text: string }) {
  try {
    const value: unknown = JSON.parse(text.trim() || "{}");
    return { ok: true as const, value };
  } catch (error: unknown) {
    return { ok: false as const, error: `Invalid JSON: ${errorText({ error })}` };
  }
}

export async function runToolByHand({
  tool,
  inputText,
  context,
}: {
  tool: InspectedTool;
  inputText: string;
  /** The chat's live tool context, handed to `execute` as the chat would. */
  context: unknown;
}): Promise<ToolRun> {
  manualCount += 1;
  const id = `manual-${Date.now()}-${manualCount}`;
  const parsed = parseJson({ text: inputText });
  const finish = startToolRun({
    id,
    tool: tool.name,
    source: "manual",
    args: parsed.ok ? parsed.value : inputText,
  });
  if (!parsed.ok) return finish({ error: parsed.error });
  const execute = tool.executor?.execute;
  if (!execute) return finish({ error: "This tool has no page-side executor to run." });

  let args = parsed.value;
  const schema = tool.executor?.inputSchema;
  if (schema) {
    const checked = await validateWithStandardSchema<unknown>(schema, parsed.value);
    if (!checked.success) {
      const issues = checked.issues
        .map((issue) => `${issue.path?.join(".") || "(input)"}: ${issue.message}`)
        .join("; ");
      return finish({ error: `Input failed the schema: ${issues}` });
    }
    args = checked.data;
  }
  try {
    const result: unknown = await execute(args, {
      toolCallId: id,
      threadId: "tool-inspector",
      context,
      emitCustomEvent: () => {},
      [INSPECTOR_RUN_FLAG]: true,
    });
    return finish({ result });
  } catch (error: unknown) {
    return finish({ error: errorText({ error }) });
  }
}
