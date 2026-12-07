/* The PDF document for a résumé in any template. */
import { Document } from "@react-pdf/renderer";
import type { ResumeDocumentV1, TemplateId } from "@repo/isomorphic/resume/schema";
import { AccentPdf } from "./AccentPdf";
import { ClassicPdf } from "./ClassicPdf";
import { ModernPdf } from "./ModernPdf";
import { SidebarPdf } from "./SidebarPdf";

const pdfTemplates: Record<TemplateId, (props: { doc: ResumeDocumentV1 }) => React.ReactElement> = {
  classic: ClassicPdf,
  sidebar: SidebarPdf,
  accent: AccentPdf,
  modern: ModernPdf,
};

export function ResumePdfDocument({
  doc,
  templateId,
  pdfTitle,
}: {
  doc: ResumeDocumentV1;
  templateId?: TemplateId;
  pdfTitle?: string;
}) {
  const tid = templateId ?? doc.meta.templateId;
  const Template = pdfTemplates[tid];
  const title = pdfTitle?.trim() || doc.header.fullName.trim() || "Resume";
  return (
    <Document title={title}>
      <Template doc={doc} />
    </Document>
  );
}
