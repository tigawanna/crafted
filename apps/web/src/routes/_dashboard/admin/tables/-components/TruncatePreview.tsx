/* What the server says a truncate would delete, and what stops it. */
import type { AdminTruncatePreviewDto } from "@/services/nest/generated/models/AdminTruncatePreviewDto";

export function TruncatePreview({
  preview,
  error,
  waitingForDate,
}: {
  preview: AdminTruncatePreviewDto | undefined;
  error: Error | null;
  waitingForDate: boolean;
}) {
  return (
    <div
      className="flex flex-col gap-1 rounded-lg border border-base-300 bg-base-200 p-3 text-sm"
      data-test="admin-truncate-preview"
    >
      <PreviewText preview={preview} error={error} waitingForDate={waitingForDate} />
    </div>
  );
}

function PreviewText({
  preview,
  error,
  waitingForDate,
}: {
  preview: AdminTruncatePreviewDto | undefined;
  error: Error | null;
  waitingForDate: boolean;
}) {
  if (waitingForDate) {
    return <p className="text-base-content/60">Pick a column and a date to see what matches.</p>;
  }
  if (error) return <p className="text-error">{error.message}</p>;
  if (!preview) return <p className="text-base-content/60">Counting rows…</p>;
  return (
    <>
      <p>
        <span className="font-semibold">{preview.rows.toLocaleString()}</span> row
        {preview.rows === 1 ? "" : "s"} will be deleted.
      </p>
      {preview.cascades.map((ref) => (
        <p key={`${ref.table}.${ref.column}`} className="text-warning">
          The database will also delete {ref.rows.toLocaleString()} rows in{" "}
          <span className="font-mono">{ref.table}</span> ({ref.column}).
        </p>
      ))}
      {preview.blockedBy.map((ref) => (
        <p key={`${ref.table}.${ref.column}`} className="text-error">
          Blocked: {ref.rows.toLocaleString()} rows in{" "}
          <span className="font-mono">{ref.table}</span> still point here.
        </p>
      ))}
    </>
  );
}
