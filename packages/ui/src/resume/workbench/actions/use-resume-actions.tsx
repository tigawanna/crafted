/* Clone, copy JSON, save PDF and delete for the résumé the workbench has open. */
import { useAppDb, useCanAddResume } from "@repo/app-db/react";
import { cloneResume } from "@repo/app-db/resume/clone-resume";
import { isCreditDenial, isPremiumRequiredDenial } from "@repo/app-db/resume/credit-gate";
import { deleteWithReferences } from "@repo/app-db/rows/library-resolve";
import { unwrapUnknownError } from "@repo/utils/errors";
import { pdf } from "@react-pdf/renderer";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { fileRevealer, saveFile } from "../../../files/save-file";
import { resumePdfFileStem } from "../../render/pdf-filename";
import { ResumePdfDocument } from "../../render/pdf/ResumePdfDocument";
import { useResumeWorkspace } from "../../resume-workspace/ResumeWorkspaceContext";
import {
  useResumeWorkbenchActions,
  useWorkbenchDocument,
  useWorkbenchTemplate,
} from "../workbench-context";

export function useResumeActions() {
  const db = useAppDb();
  const canAddResume = useCanAddResume();
  const navigate = useNavigate();
  const { resume } = useResumeWorkspace();
  const { id: resumeId, name: title } = resume;
  const resumeDocument = useWorkbenchDocument();
  const { templateId } = useWorkbenchTemplate();
  const { closeDialog } = useResumeWorkbenchActions();
  const [savingPdf, setSavingPdf] = useState(false);

  async function cloneCurrent() {
    if (!canAddResume) {
      toast.error("You must be signed in to clone a résumé");
      return;
    }
    try {
      const result = await cloneResume(db, resumeId);
      toast.success(`Cloned as “${result.name}”`);
      closeDialog();
      void navigate({
        to: "/resumes/$resumeId",
        params: { resumeId: result.resumeId },
        search: { tab: "edit" },
      });
    } catch (err: unknown) {
      // The guard already opened the out-of-credits dialog.
      if (isCreditDenial(err) || isPremiumRequiredDenial(err)) return;
      toast.error("Failed to clone résumé", { description: unwrapUnknownError(err).message });
    }
  }

  async function copyJson() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(resumeDocument, null, 2));
      toast.success("Résumé JSON copied");
    } catch (err: unknown) {
      toast.error("Failed to copy résumé JSON", { description: unwrapUnknownError(err).message });
    }
  }

  async function savePdf() {
    setSavingPdf(true);
    try {
      const fileStem = resumePdfFileStem(title, resumeDocument);
      const blob = await pdf(
        <ResumePdfDocument doc={resumeDocument} templateId={templateId} pdfTitle={fileStem} />,
      ).toBlob();
      const result = await saveFile({ blob, fileName: `${fileStem}.pdf` });
      if (result === "cancelled") return;
      const reveal = fileRevealer();
      const { path } = result;
      toast.success("PDF saved", {
        description: path ?? undefined,
        action:
          path && reveal
            ? { label: "Show in folder", onClick: () => void reveal({ path }) }
            : undefined,
      });
    } catch (err: unknown) {
      toast.error("Failed to save PDF", { description: unwrapUnknownError(err).message });
    } finally {
      setSavingPdf(false);
    }
  }

  async function deleteCurrent() {
    try {
      await navigate({ to: "/resumes", replace: true });
      deleteWithReferences(db, "resume", resumeId);
      toast.success(`Deleted “${title}”`);
    } catch (err: unknown) {
      toast.error("Failed to delete résumé", { description: unwrapUnknownError(err).message });
    }
  }

  return { db, resumeId, title, savingPdf, cloneCurrent, copyJson, savePdf, deleteCurrent };
}
