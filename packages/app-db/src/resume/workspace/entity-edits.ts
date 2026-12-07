/* Create, update, remove and reorder for experience, education, project and talk entries. */
import { removeEntity, setExperienceBullets, swapEntities } from "@repo/isomorphic/resume/layout";
import { resolveBulletIds } from "../../rows/library-resolve";
import { joinSearchable, nowMs } from "../../rows/row-helpers";
import { entityResolvers } from "./resolve-entities";
import type { LayoutOps, WorkspaceScope } from "./scope";
import type { EducationDraft, ExperienceDraft, ProjectDraft, TalkDraft } from "./types";

export function entityEdits({ scope, layout }: { scope: WorkspaceScope; layout: LayoutOps }) {
  const { db } = scope;
  const { edit, addToLayout } = layout;
  const { resolveExperience, resolveEducation, resolveProject, resolveTalk } =
    entityResolvers(scope);

  return {
    async createExperience(values: ExperienceDraft) {
      const id = resolveExperience(values);
      addToLayout("experiences", id);
      return { id };
    },
    async updateExperience(id: string, values: ExperienceDraft) {
      db.collections.resumeExperience.update(id, (draft) => {
        draft.company = values.company;
        draft.role = values.role;
        draft.startDate = values.startDate;
        draft.endDate = values.endDate;
        draft.location = values.location;
        draft.searchableText = joinSearchable(values.company, values.role, values.location);
        draft.updatedAt = nowMs();
      });
    },
    async deleteExperience(id: string) {
      edit((layout) => removeEntity(layout, "experiences", id));
    },
    async reorderExperience(idA: string, idB: string) {
      edit((layout) => swapEntities(layout, "experiences", idA, idB));
    },
    async updateExperienceBullets(experienceId: string, bullets: string[]) {
      const ids = resolveBulletIds(db, experienceId, bullets);
      edit((layout) => setExperienceBullets(layout, experienceId, ids));
    },
    async createEducation(values: EducationDraft) {
      const id = resolveEducation(values);
      addToLayout("education", id);
      return { id };
    },
    async updateEducation(id: string, values: EducationDraft) {
      db.collections.resumeEducation.update(id, (draft) => {
        draft.school = values.school;
        draft.degree = values.degree;
        draft.field = values.field;
        draft.startDate = values.startDate;
        draft.endDate = values.endDate;
        draft.description = values.description;
        draft.searchableText = joinSearchable(values.school, values.degree, values.field);
        draft.updatedAt = nowMs();
      });
    },
    async deleteEducation(id: string) {
      edit((layout) => removeEntity(layout, "education", id));
    },
    async reorderEducation(idA: string, idB: string) {
      edit((layout) => swapEntities(layout, "education", idA, idB));
    },
    async createProject(values: ProjectDraft) {
      const id = resolveProject({ ...values, tech: JSON.stringify(values.tech) });
      addToLayout("projects", id);
      return { id };
    },
    async updateProject(id: string, values: ProjectDraft) {
      db.collections.resumeProject.update(id, (draft) => {
        draft.name = values.name;
        draft.url = values.url;
        draft.homepageUrl = values.homepageUrl;
        draft.description = values.description;
        draft.tech = JSON.stringify(values.tech);
        draft.searchableText = joinSearchable(values.name, values.description, values.url);
        draft.updatedAt = nowMs();
      });
    },
    async deleteProject(id: string) {
      edit((layout) => removeEntity(layout, "projects", id));
    },
    async reorderProject(idA: string, idB: string) {
      edit((layout) => swapEntities(layout, "projects", idA, idB));
    },
    async createTalk(values: TalkDraft) {
      const id = resolveTalk({ ...values, links: JSON.stringify(values.links ?? []) });
      addToLayout("talks", id);
      return { id };
    },
    async updateTalk(id: string, values: TalkDraft) {
      db.collections.resumeTalk.update(id, (draft) => {
        draft.title = values.title;
        draft.event = values.event;
        draft.date = values.date;
        draft.description = values.description;
        draft.links = JSON.stringify(values.links ?? []);
        draft.searchableText = joinSearchable(values.title, values.event, values.description);
        draft.updatedAt = nowMs();
      });
    },
    async deleteTalk(id: string) {
      edit((layout) => removeEntity(layout, "talks", id));
    },
    async reorderTalk(idA: string, idB: string) {
      edit((layout) => swapEntities(layout, "talks", idA, idB));
    },
  };
}
