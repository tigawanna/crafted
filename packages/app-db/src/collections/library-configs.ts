/* Keys and indexes for the résumé library tables. */
import { BasicIndex } from "@tanstack/db";
import type {
  Resume,
  ResumeCertification,
  ResumeContact,
  ResumeEducation,
  ResumeEducationBullet,
  ResumeExperience,
  ResumeExperienceBullet,
  ResumeLanguage,
  ResumeLink,
  ResumeNote,
  ResumeProject,
  ResumeSkill,
  ResumeSkillGroup,
  ResumeSummary,
  ResumeTalk,
  ResumeVolunteer,
} from "../schemas";
import { byCreatedAt, byId, byUpdatedAt, libraryIndexes } from "./indexes";
import type { AppCollectionDefs } from "./types";

type LibraryKeys =
  | "resume"
  | "resumeExperience"
  | "resumeExperienceBullet"
  | "resumeEducation"
  | "resumeEducationBullet"
  | "resumeSkillGroup"
  | "resumeSkill"
  | "resumeContact"
  | "resumeProject"
  | "resumeSummary"
  | "resumeNote"
  | "resumeLink"
  | "resumeLanguage"
  | "resumeCertification"
  | "resumeVolunteer"
  | "resumeTalk";

export const libraryCollectionConfigs: Pick<AppCollectionDefs, LibraryKeys> = {
  resume: {
    getKey: (row) => row.id,
    indexes: [...libraryIndexes<Resume>(), byCreatedAt<Resume>()],
  },

  resumeExperience: {
    getKey: (row) => row.id,
    indexes: libraryIndexes<ResumeExperience>(),
  },
  resumeExperienceBullet: {
    getKey: (row) => row.id,
    indexes: [
      byId<ResumeExperienceBullet>(),
      { select: (r) => r.experienceId, indexType: BasicIndex, name: "by-experience" },
      byUpdatedAt<ResumeExperienceBullet>(),
    ],
  },

  resumeEducation: {
    getKey: (row) => row.id,
    indexes: libraryIndexes<ResumeEducation>(),
  },
  resumeEducationBullet: {
    getKey: (row) => row.id,
    indexes: [
      byId<ResumeEducationBullet>(),
      { select: (r) => r.educationId, indexType: BasicIndex, name: "by-education" },
      byUpdatedAt<ResumeEducationBullet>(),
    ],
  },

  resumeSkillGroup: {
    getKey: (row) => row.id,
    indexes: libraryIndexes<ResumeSkillGroup>(),
  },
  resumeSkill: {
    getKey: (row) => row.id,
    indexes: libraryIndexes<ResumeSkill>(),
  },

  resumeContact: {
    getKey: (row) => row.id,
    indexes: libraryIndexes<ResumeContact>(),
  },

  resumeProject: {
    getKey: (row) => row.id,
    indexes: libraryIndexes<ResumeProject>(),
  },

  resumeSummary: {
    getKey: (row) => row.id,
    indexes: libraryIndexes<ResumeSummary>(),
  },

  resumeNote: {
    getKey: (row) => row.id,
    indexes: libraryIndexes<ResumeNote>(),
  },

  resumeLink: {
    getKey: (row) => row.id,
    indexes: libraryIndexes<ResumeLink>(),
  },

  resumeLanguage: {
    getKey: (row) => row.id,
    indexes: libraryIndexes<ResumeLanguage>(),
  },

  resumeCertification: {
    getKey: (row) => row.id,
    indexes: libraryIndexes<ResumeCertification>(),
  },

  resumeVolunteer: {
    getKey: (row) => row.id,
    indexes: libraryIndexes<ResumeVolunteer>(),
  },

  resumeTalk: {
    getKey: (row) => row.id,
    indexes: libraryIndexes<ResumeTalk>(),
  },
};
