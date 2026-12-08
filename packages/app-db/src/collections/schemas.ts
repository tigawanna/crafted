/* Each app collection's Zod row schema, for hosts that validate rows crossing a boundary. */
import type { z } from "zod";
import * as s from "../schemas";
import type { AppCollectionName, AppRow } from "./types";

/** `satisfies` keeps this in step with the registry: a new collection fails to compile until listed. */
export const appCollectionSchemas = {
  resume: s.resumeSchema,
  resumeExperience: s.resumeExperienceSchema,
  resumeExperienceBullet: s.resumeExperienceBulletSchema,
  resumeEducation: s.resumeEducationSchema,
  resumeEducationBullet: s.resumeEducationBulletSchema,
  resumeSkillGroup: s.resumeSkillGroupSchema,
  resumeSkill: s.resumeSkillSchema,
  resumeContact: s.resumeContactSchema,
  resumeProject: s.resumeProjectSchema,
  resumeSummary: s.resumeSummarySchema,
  resumeNote: s.resumeNoteSchema,
  resumeLink: s.resumeLinkSchema,
  resumeLanguage: s.resumeLanguageSchema,
  resumeCertification: s.resumeCertificationSchema,
  resumeVolunteer: s.resumeVolunteerSchema,
  resumeTalk: s.resumeTalkSchema,
  resumeAiChat: s.resumeAiChatSchema,
  resumeAiConversation: s.resumeAiConversationSchema,
  resumeAiMessage: s.resumeAiMessageSchema,
  savedProject: s.savedProjectSchema,
  job: s.jobSchema,
  coverLetter: s.coverLetterSchema,
  applicationAnswer: s.applicationAnswerSchema,
  assistantSkill: s.assistantSkillSchema,
  settings: s.appSettingsSchema,
} satisfies { [K in AppCollectionName]: z.ZodType<AppRow<K>> };
