import { cn } from "../../../lib/utils";
import { diffWords } from "diff";
import type { ReactNode } from "react";
import type { FieldChange, MutationPreview } from "./mutation-preview";

/** Field-by-field diff for an approval card: old value in red, new value in green. */
export function MutationDiff({ preview }: { preview: MutationPreview }) {
  if (!preview.rowFound) {
    return (
      <p className="text-xs text-destructive" data-test="mutation-diff-missing-row">
        This row isn't on this device, so there is nothing to compare against.
      </p>
    );
  }
  if (preview.changes.length === 0) {
    return (
      <p className="text-xs text-muted-foreground" data-test="mutation-diff-no-change">
        No field changes value.
      </p>
    );
  }
  return (
    <div
      className="flex max-h-72 flex-col gap-2 overflow-auto rounded-lg border border-border/60 bg-background/60 p-2"
      data-test="mutation-diff"
    >
      {preview.changes.map((change) => (
        <FieldDiff key={change.field} change={change} />
      ))}
      {preview.unchanged.length > 0 ? (
        <p className="text-xs text-muted-foreground">Unchanged: {preview.unchanged.join(", ")}</p>
      ) : null}
    </div>
  );
}

function FieldDiff({ change }: { change: FieldChange }) {
  // Both sides present: highlight only the words that differ, like a code review.
  const parts =
    change.before !== null && change.after !== null ? diffWords(change.before, change.after) : null;
  return (
    <div className="flex flex-col gap-0.5" data-test="mutation-diff-field">
      <p className="text-xs font-medium text-muted-foreground">{change.field}</p>
      {change.before !== null ? (
        <DiffLine kind="remove">
          {parts
            ? parts
                .filter((part) => !part.added)
                .map((part, index) => (
                  <span key={index} className={cn(part.removed && "rounded-sm bg-error/25")}>
                    {part.value}
                  </span>
                ))
            : change.before}
        </DiffLine>
      ) : null}
      {change.after !== null ? (
        <DiffLine kind="add">
          {parts
            ? parts
                .filter((part) => !part.removed)
                .map((part, index) => (
                  <span key={index} className={cn(part.added && "rounded-sm bg-success/25")}>
                    {part.value}
                  </span>
                ))
            : change.after}
        </DiffLine>
      ) : null}
    </div>
  );
}

function DiffLine({ kind, children }: { kind: "add" | "remove"; children: ReactNode }) {
  return (
    <div
      className={cn(
        "flex rounded-md px-2 py-1 text-xs leading-5 whitespace-pre-wrap break-words",
        kind === "add" ? "bg-success/10 text-success" : "bg-error/10 text-error",
      )}
      data-test={`mutation-diff-${kind}`}
    >
      <span className="w-4 shrink-0 select-none opacity-60">{kind === "add" ? "+" : "−"}</span>
      <span className="min-w-0">{children}</span>
    </div>
  );
}
