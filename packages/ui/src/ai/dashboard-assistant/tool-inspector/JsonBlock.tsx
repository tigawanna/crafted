import { formatPayload } from "../../resume-ai/resume-ai-message-utils";

/** A labelled, scrollable block of pretty JSON (or plain text). */
export function JsonBlock({ label, value }: { label: string; value: unknown }) {
  const text = typeof value === "string" ? value : formatPayload(value);
  return (
    <div className="grid min-w-0 gap-1">
      <span className="text-[0.68rem] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </span>
      <pre className="max-h-64 min-w-0 overflow-auto rounded-md bg-base-200/70 p-2 font-mono text-[0.7rem] leading-relaxed whitespace-pre-wrap break-all text-base-content/90">
        {text || "—"}
      </pre>
    </div>
  );
}

export function formatChars({ chars }: { chars: number }) {
  return chars >= 1000 ? `${(chars / 1000).toFixed(1)}k chars` : `${chars} chars`;
}
