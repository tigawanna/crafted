import type { ToolHint } from "@repo/ai-chat/tools/inspector/tool-hints";
import { cn } from "../../../lib/utils";
import { AlertTriangle, Info } from "lucide-react";
import { CopyButton } from "./CopyButton";

/** Plain-text hints for one tool, ready to paste into an issue or a prompt. */
export function hintsText({
  toolName,
  hints,
}: {
  toolName: string;
  hints: ReadonlyArray<ToolHint>;
}) {
  const lines = hints.map((hint) => `- [${hint.level}] ${hint.message}`);
  return [`Tool \`${toolName}\`:`, ...lines].join("\n");
}

/** The tuning hints for one tool; each one, or all at once, can be copied. */
export function ToolHintList({
  toolName,
  hints,
}: {
  toolName: string;
  hints: ReadonlyArray<ToolHint>;
}) {
  if (hints.length === 0) {
    return <p className="text-xs text-success">Nothing obvious to tune.</p>;
  }
  return (
    <div className="grid min-w-0 gap-1">
      <div className="-mt-1 flex justify-end">
        <CopyButton
          text={hintsText({ toolName, hints })}
          label="Copy all"
          title={`Copy all hints for ${toolName}`}
        />
      </div>
      <ul className="grid gap-1" data-test="tool-inspector-hints">
        {hints.map((hint) => (
          <li
            key={hint.message}
            className={cn(
              "group/hint flex items-start gap-1.5 rounded-md px-1.5 py-1 text-xs leading-snug select-text hover:bg-base-200/70",
              hint.level === "warn" ? "text-warning" : "text-muted-foreground",
            )}
          >
            {hint.level === "warn" ? (
              <AlertTriangle className="mt-0.5 size-3 shrink-0" />
            ) : (
              <Info className="mt-0.5 size-3 shrink-0" />
            )}
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{hint.message}</span>
            <span className="opacity-0 transition-opacity group-hover/hint:opacity-100 focus-within:opacity-100">
              <CopyButton text={`${toolName}: ${hint.message}`} title="Copy this hint" />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
