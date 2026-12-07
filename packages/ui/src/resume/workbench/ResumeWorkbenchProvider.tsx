/* Page state for one résumé's workbench: store, workspace adapter, and the import review dialog. */
import {
  summarizeImport,
  type ImportChoices,
  type ResumeImportPlan,
} from "@repo/app-db/resume-import/plan-resume-import";
import type { AppDb } from "@repo/app-db/collections/types";
import { createEventSourcedResumeWorkspace } from "@repo/app-db/resume/workspace/create-workspace";
import type { WorkbenchTab } from "@repo/isomorphic/agentic/tool-schemas/resume/index";
import type { EventSourcedResumeSnapshots } from "@repo/isomorphic/resume/assemble-detail";
import { resumeDetailToDocument } from "@repo/isomorphic/resume/converters";
import type { ResumeDetailDTO } from "@repo/isomorphic/resume/dto";
import type { ResumeDocumentV1 } from "@repo/isomorphic/resume/schema";
import { unwrapUnknownError } from "@repo/utils/errors";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useSelector } from "@tanstack/react-store";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ResumeImportReview } from "../resume-import/ResumeImportReview";
import { ResumeWorkspaceProvider } from "../resume-workspace/ResumeWorkspaceContext";
import { createResumeWorkbenchStore } from "./resume-workbench-store";
import {
  importMutationKey,
  ResumeWorkbenchContext,
  type ResumeWorkbenchContextValue,
} from "./workbench-context";

const NO_CHOICES: ImportChoices = new Map();

interface ResumeWorkbenchProviderProps {
  db: AppDb;
  detail: ResumeDetailDTO;
  snapshots: EventSourcedResumeSnapshots;
  children: ReactNode;
}

/**
 * Mount it with `key={resumeId}` so another résumé gets a fresh store and a
 * fresh opened copy.
 */
export function ResumeWorkbenchProvider({
  db,
  detail,
  snapshots,
  children,
}: ResumeWorkbenchProviderProps) {
  const [{ store, actions: storeActions }] = useState(() =>
    createResumeWorkbenchStore({
      resumeId: detail.id,
      openedDocument: resumeDetailToDocument(detail),
    }),
  );
  const draftTemplateId = useSelector(store, (state) => state.draftTemplateId);
  const importReview = useSelector(store, (state) => state.importReview);
  const navigate = useNavigate();

  const workspace = createEventSourcedResumeWorkspace(
    db,
    { ...detail, templateId: draftTemplateId ?? detail.templateId },
    snapshots,
  );

  const importMutation = useMutation({
    mutationKey: importMutationKey({ resumeId: detail.id }),
    mutationFn: async (input: { plan: ResumeImportPlan; choices: ImportChoices }) => {
      await workspace.applyDocumentImport(input.plan, input.choices);
      return summarizeImport(input.plan, input.choices);
    },
    onSuccess(summary) {
      toast.success("Résumé imported", {
        description: `${summary.created} new, ${summary.updated} updated, ${summary.reused} reused`,
      });
      storeActions.endImportReview();
    },
    onError(err: unknown) {
      toast.error("Failed to import résumé", { description: unwrapUnknownError(err).message });
    },
    meta: { invalidates: [["resumes"]] },
  });

  async function goToTab(tab: WorkbenchTab) {
    await navigate({
      to: "/resumes/$resumeId",
      params: { resumeId: detail.id },
      search: { tab },
      replace: true,
    });
  }

  async function focusTargetJob() {
    await goToTab("edit");
    requestAnimationFrame(() => {
      document
        .getElementById("resume-section-target-job")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function importDocument(doc: ResumeDocumentV1, options: { onApplied?: () => void } = {}) {
    const plan = workspace.planDocumentImport(doc);
    if (summarizeImport(plan, NO_CHOICES).needsReview === 0) {
      importMutation.mutate({ plan, choices: NO_CHOICES }, { onSuccess: options.onApplied });
      return;
    }
    storeActions.beginImportReview(plan, options.onApplied);
  }

  const value: ResumeWorkbenchContextValue = {
    store,
    savedTemplateId: detail.templateId,
    actions: { ...storeActions, goToTab, focusTargetJob, importDocument },
  };

  return (
    <ResumeWorkbenchContext value={value}>
      <ResumeWorkspaceProvider value={workspace}>
        {children}
        <ResumeImportReview
          key={importReview?.round ?? 0}
          plan={importReview?.plan ?? null}
          isApplying={importMutation.isPending}
          onCancel={storeActions.endImportReview}
          onApply={(choices) => {
            if (!importReview) return;
            importMutation.mutate(
              { plan: importReview.plan, choices },
              { onSuccess: importReview.onApplied },
            );
          }}
        />
      </ResumeWorkspaceProvider>
    </ResumeWorkbenchContext>
  );
}
