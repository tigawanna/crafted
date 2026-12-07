/* The rendered PDF in an iframe, with a spinner while it builds. */
import { Loader2 } from "lucide-react";

type PdfPreviewPanelProps = {
  generating: boolean;
  blobUrl: string | null;
  fileLabel: string;
};

function PdfPreviewBody({ generating, blobUrl, fileLabel }: PdfPreviewPanelProps) {
  if (generating && !blobUrl) {
    return (
      <div className="flex h-[72vh] min-h-150 items-center justify-center">
        <Loader2 className="text-base-content/40 size-8 animate-spin" />
      </div>
    );
  }
  if (blobUrl) {
    return (
      <iframe
        src={blobUrl}
        title={fileLabel}
        className="h-[72vh] min-h-150 w-full rounded-md border bg-white"
        data-test="pdf-preview-iframe"
      />
    );
  }
  return (
    <p className="text-base-content/60 py-12 text-center text-sm">
      Regenerate to build the PDF preview.
    </p>
  );
}

export function PdfPreviewPanel({ generating, blobUrl, fileLabel }: PdfPreviewPanelProps) {
  return (
    <section
      className="bg-base-200 border-base-content/10 min-w-0 overflow-hidden rounded-lg border"
      data-test="resume-pdf-preview-panel"
    >
      <div className="border-base-content/10 flex min-h-12 items-center justify-between gap-3 border-b px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">PDF preview</h2>
          <p className="text-muted-foreground truncate text-xs">{fileLabel}</p>
        </div>
        {generating ? (
          <span className="text-muted-foreground inline-flex items-center gap-2 text-xs">
            <Loader2 className="size-3.5 animate-spin" />
            Rendering
          </span>
        ) : null}
      </div>
      <div className="bg-base-100 p-3">
        <PdfPreviewBody generating={generating} blobUrl={blobUrl} fileLabel={fileLabel} />
      </div>
    </section>
  );
}
