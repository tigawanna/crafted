/* The workbench context and the hooks pages and tabs read it through. */
import type { WorkbenchTab } from "@repo/isomorphic/agentic/tool-schemas/resume/index";
import { resumeDetailToDocument } from "@repo/isomorphic/resume/converters";
import type { ResumeDocumentV1, TemplateId } from "@repo/isomorphic/resume/schema";
import { useIsMutating } from "@tanstack/react-query";
import { useSelector } from "@tanstack/react-store";
import { createContext, useContext } from "react";
import { useResumeWorkspace } from "../resume-workspace/ResumeWorkspaceContext";
import type { ResumeWorkbench, ResumeWorkbenchState } from "./resume-workbench-store";

export function importMutationKey({ resumeId }: { resumeId: string }) {
  return ["resume-import", resumeId];
}

export interface ResumeWorkbenchContextValue {
  store: ResumeWorkbench["store"];
  savedTemplateId: TemplateId;
  actions: ResumeWorkbench["actions"] & {
    goToTab: (tab: WorkbenchTab) => Promise<void>;
    focusTargetJob: () => Promise<void>;
    /** Applies straight away when every item has one sensible outcome, otherwise opens the review dialog. */
    importDocument: (doc: ResumeDocumentV1, options?: { onApplied?: () => void }) => void;
  };
}

export const ResumeWorkbenchContext = createContext<ResumeWorkbenchContextValue | null>(null);

function useResumeWorkbenchContext() {
  const value = useContext(ResumeWorkbenchContext);
  if (!value) {
    throw new Error("Resume workbench context is missing");
  }
  return value;
}

export function useResumeWorkbench<T>(selector: (state: ResumeWorkbenchState) => T) {
  return useSelector(useResumeWorkbenchContext().store, selector);
}

export function useResumeWorkbenchActions() {
  return useResumeWorkbenchContext().actions;
}

/** The template the page shows, and whether it differs from the saved one. */
export function useWorkbenchTemplate() {
  const { savedTemplateId } = useResumeWorkbenchContext();
  const draftTemplateId = useResumeWorkbench((state) => state.draftTemplateId);
  const templateId = draftTemplateId ?? savedTemplateId;
  return { templateId, hasUnsavedChange: templateId !== savedTemplateId };
}

export function useResumeImportPending() {
  const resumeId = useResumeWorkbench((state) => state.resumeId);
  return useIsMutating({ mutationKey: importMutationKey({ resumeId }) }) > 0;
}

/** The résumé document as the page shows it, including an unsaved template pick. */
export function useWorkbenchDocument() {
  return resumeDetailToDocument(useResumeWorkspace().resume);
}
