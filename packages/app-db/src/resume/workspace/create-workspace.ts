/* High-level résumé workspace operations over an AppDb: edits, imports, detach/attach. */
import type { ResumeDetailDTO } from "@repo/isomorphic/resume/dto";
import type { EventSourcedResumeSnapshots } from "@repo/isomorphic/resume/assemble-detail";
import { setEntities } from "@repo/isomorphic/resume/layout";
import type { ResumeDocumentV1 } from "@repo/isomorphic/resume/schema";
import type { AppDb } from "../../collections/types";
import {
  applyResumeImport,
  planResumeImport,
  type ImportChoices,
  type ResumeImportPlan,
} from "../../resume-import/plan-resume-import";
import { attachJobToResume, saveResumeTargetJob } from "../../rows/jobs/job-rows";
import { joinSearchable, nowMs } from "../../rows/row-helpers";
import { entityEdits } from "./entity-edits";
import { libraryResolvers } from "./resolve-library";
import { layoutOps } from "./scope";
import { workspaceSearches } from "./searches";
import type {
  AttachableLibraryKey,
  ContactDraft,
  LinkDraft,
  ResumeMetadataDraft,
  ResumeWorkspaceAdapter,
  SkillGroupDraft,
  TargetJobDraft,
} from "./types";

export function createEventSourcedResumeWorkspace(
  db: AppDb,
  detail: ResumeDetailDTO,
  snapshots: EventSourcedResumeSnapshots,
): ResumeWorkspaceAdapter {
  const resumeId = detail.id;
  const userId = detail.userId;
  const scope = { db, resumeId, userId };
  const layout = layoutOps(scope);
  const { edit, addToLayout } = layout;
  const { contactIds, linkIds, summaryIds, noteIds, skillGroupEntries } = libraryResolvers(scope);

  return {
    mode: "local",
    resume: detail,
    searches: workspaceSearches({ snapshots }),
    async updateMetadata(values: ResumeMetadataDraft) {
      db.collections.resume.update(resumeId, (draft) => {
        draft.name = values.name;
        draft.fullName = values.fullName;
        draft.headline = values.headline;
        draft.description = values.description;
        draft.templateId = values.templateId;
        draft.searchableText = joinSearchable(
          values.name,
          values.fullName,
          values.headline,
          values.description,
        );
        draft.updatedAt = nowMs();
      });
    },
    async attachJob(jobId: string | null) {
      attachJobToResume(db, resumeId, jobId);
    },
    async saveTargetJob(values: TargetJobDraft) {
      const job = saveResumeTargetJob(db, userId, resumeId, values);
      return { id: job.id };
    },
    async attachLibraryRows(key: AttachableLibraryKey, ids: string[]) {
      for (const id of ids) addToLayout(key, id);
    },
    async updateContacts(contacts: ContactDraft[]) {
      const ids = contactIds(contacts);
      edit((layout) => setEntities(layout, "contacts", ids));
    },
    async updateLinks(links: LinkDraft[]) {
      const ids = linkIds(links);
      edit((layout) => setEntities(layout, "links", ids));
    },
    async updateSummary(text: string) {
      const ids = summaryIds(text);
      edit((layout) => setEntities(layout, "summaries", ids));
    },
    async updateNotes(values: { label: string; text: string }) {
      const ids = noteIds(values);
      edit((layout) => setEntities(layout, "notes", ids));
    },
    async updateSkillGroups(groups: SkillGroupDraft[]) {
      const skillGroups = skillGroupEntries(groups);
      edit((layout) => ({ ...layout, skillGroups }));
    },
    ...entityEdits({ scope, layout }),
    planDocumentImport(doc: ResumeDocumentV1) {
      return planResumeImport(db, { resumeId, userId }, doc);
    },
    async applyDocumentImport(plan: ResumeImportPlan, choices?: ImportChoices) {
      applyResumeImport(db, plan, choices);
    },
    /**
     * Rewrites the résumé from a document by linking to existing library rows
     * wherever one matches (exactly or closely), so a regenerated résumé adds
     * only what is new. Uses each item's default action; the Prompt tab shows
     * the plan for review first.
     */
    async replaceDocument(doc: ResumeDocumentV1) {
      applyResumeImport(db, planResumeImport(db, { resumeId, userId }, doc));
    },
  };
}
