/* Delete and clone for rows in the résumé list. */
import { useAppDb, useCanAddResume } from "@repo/app-db/react";
import { cloneResume } from "@repo/app-db/resume/clone-resume";
import { isCreditDenial, isPremiumRequiredDenial } from "@repo/app-db/resume/credit-gate";
import { deleteWithReferences } from "@repo/app-db/rows/library-resolve";
import { unwrapUnknownError } from "@repo/utils/errors";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

export function useResumeRowActions() {
  const db = useAppDb();
  const canAddResume = useCanAddResume();
  const navigate = useNavigate();

  function handleDelete(id: string) {
    try {
      deleteWithReferences(db, "resume", id);
      toast.success("Résumé deleted");
    } catch (err: unknown) {
      toast.error("Failed to delete", { description: unwrapUnknownError(err).message });
    }
  }

  async function handleClone(sourceId: string) {
    if (!canAddResume) {
      toast.error("You must be signed in to clone a résumé");
      return;
    }
    try {
      const result = await cloneResume(db, sourceId);
      toast.success("Résumé cloned");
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

  return { handleDelete, handleClone };
}
