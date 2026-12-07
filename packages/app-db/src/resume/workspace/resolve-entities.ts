/* Find-or-create for the sectioned library rows a résumé lists (experience, education, projects, talks). */
import { joinSearchable, libraryRowBase } from "../../rows/row-helpers";
import {
  educationIndex,
  experienceIndex,
  projectIndex,
  talkIndex,
} from "../../rows/library-resolve";
import type { WorkspaceScope } from "./scope";
import type { EducationDraft, ExperienceDraft, ProjectDraft, TalkDraft } from "./types";

export function entityResolvers({ db, userId }: WorkspaceScope) {
  function resolveExperience(values: ExperienceDraft) {
    return experienceIndex(db, userId).resolve(
      { company: values.company, role: values.role, startDate: values.startDate },
      () => {
        const base = libraryRowBase(userId);
        db.collections.resumeExperience.insert({
          ...base,
          ...values,
          searchableText: joinSearchable(values.company, values.role, values.location),
        });
        return base.id;
      },
    );
  }

  function resolveEducation(values: EducationDraft) {
    return educationIndex(db, userId).resolve(
      { school: values.school, degree: values.degree, field: values.field },
      () => {
        const base = libraryRowBase(userId);
        db.collections.resumeEducation.insert({
          ...base,
          ...values,
          searchableText: joinSearchable(values.school, values.degree, values.field),
        });
        return base.id;
      },
    );
  }

  function resolveProject(values: Omit<ProjectDraft, "tech"> & { tech: string }) {
    return projectIndex(db, userId).resolve({ name: values.name, url: values.url }, () => {
      const base = libraryRowBase(userId);
      db.collections.resumeProject.insert({
        ...base,
        name: values.name,
        url: values.url,
        homepageUrl: values.homepageUrl,
        description: values.description,
        tech: values.tech,
        searchableText: joinSearchable(values.name, values.description, values.url),
      });
      return base.id;
    });
  }

  function resolveTalk(values: Omit<TalkDraft, "links"> & { links: string }) {
    return talkIndex(db, userId).resolve({ title: values.title, event: values.event }, () => {
      const base = libraryRowBase(userId);
      db.collections.resumeTalk.insert({
        ...base,
        title: values.title,
        event: values.event,
        date: values.date,
        description: values.description,
        links: values.links,
        searchableText: joinSearchable(values.title, values.event, values.description),
      });
      return base.id;
    });
  }

  return { resolveExperience, resolveEducation, resolveProject, resolveTalk };
}
