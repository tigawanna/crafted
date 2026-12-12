import { useEventSourcedDb } from "@/data-access-layer/event-sourced/provider";
import { cn } from "@/lib/utils";
import {
  proposedResumeDiff,
  snapshotResumeJson,
  type ResumeJsonDiffLine,
} from "@/routes/_dashboard/-ai/-utils/resume-json-diff";

function marker(kind: ResumeJsonDiffLine["kind"]) {
  if (kind === "add") return "+";
  if (kind === "remove") return "−";
  return " ";
}

/**
 * The `replace_resume_document` approval body: the résumé's JSON as stored
 * now against the proposed document, with only the lines that change (plus a
 * little context). Keys are sorted on both sides so order never shows.
 */
export function ResumeReplaceDiff({
  resumeId,
  document,
}: {
  resumeId: string | null;
  document: unknown;
}) {
  const db = useEventSourcedDb();
  const currentJson = resumeId ? snapshotResumeJson(db, resumeId) : null;
  const diff = proposedResumeDiff({ currentJson, proposed: document });

  if (diff.hunks.length === 0) {
    return (
      <p className="text-xs text-muted-foreground" data-test="ai-replace-diff-empty">
        The proposed document matches this résumé; nothing would change.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-1" data-test="ai-replace-diff">
      <p className="text-xs text-muted-foreground">
        {currentJson === null ? "New content (this résumé is not on this device). " : null}
        <span className="text-success">+{diff.added}</span>{" "}
        <span className="text-error">−{diff.removed}</span> lines
      </p>
      <div className="max-h-72 overflow-auto rounded-md bg-base-200 font-mono text-xs leading-5">
        {diff.hunks.map((hunk) => (
          <div key={`${hunk.oldStart}:${hunk.newStart}`} className="border-b border-border/40">
            {hunk.lines.map((line, index) => (
              <div
                key={index}
                className={cn(
                  "flex px-2 whitespace-pre-wrap break-all",
                  line.kind === "add" && "bg-success/10 text-success",
                  line.kind === "remove" && "bg-error/10 text-error",
                  line.kind === "context" && "text-base-content/60",
                )}
              >
                <span className="w-4 shrink-0 select-none opacity-60">{marker(line.kind)}</span>
                <span className="min-w-0">{line.text}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
