/* Schema-checked upsert/remove for every synced collection, used by restore and revert. */
import type { z } from "zod";
import type { AppCollectionDefs, AppDb } from "../../collections/types";
import * as s from "../../schemas";

export type RowWriter = {
  has: (key: string) => boolean;
  read: (key: string) => Record<string, unknown> | undefined;
  upsert: (key: string, row: Record<string, unknown>) => void;
  remove: (key: string) => void;
};

export function rowWriter<T extends object>(
  collection: {
    has: (key: string) => boolean;
    get: (key: string) => T | undefined;
    insert: (row: T) => unknown;
    update: (key: string, updater: (draft: T) => void) => unknown;
    delete: (key: string) => unknown;
  },
  schema: z.ZodType<T>,
): RowWriter {
  return {
    has: (key) => collection.has(key),
    read(key) {
      const row = collection.get(key);
      return row ? Object.fromEntries(Object.entries(row)) : undefined;
    },
    upsert(key, row) {
      const parsed = schema.parse(row);
      if (!collection.has(key)) {
        collection.insert(parsed);
        return;
      }
      collection.update(key, (draft) => {
        Object.assign(draft, parsed);
      });
    },
    remove: (key) => {
      collection.delete(key);
    },
  };
}

/** `satisfies` keeps this in step with the registry: a new synced collection fails to compile until it is listed. */
export function rowWriters(db: AppDb) {
  const c = db.collections;
  return {
    resume: rowWriter(c.resume, s.resumeSchema),
    resumeExperience: rowWriter(c.resumeExperience, s.resumeExperienceSchema),
    resumeExperienceBullet: rowWriter(c.resumeExperienceBullet, s.resumeExperienceBulletSchema),
    resumeEducation: rowWriter(c.resumeEducation, s.resumeEducationSchema),
    resumeEducationBullet: rowWriter(c.resumeEducationBullet, s.resumeEducationBulletSchema),
    resumeSkillGroup: rowWriter(c.resumeSkillGroup, s.resumeSkillGroupSchema),
    resumeSkill: rowWriter(c.resumeSkill, s.resumeSkillSchema),
    resumeContact: rowWriter(c.resumeContact, s.resumeContactSchema),
    resumeProject: rowWriter(c.resumeProject, s.resumeProjectSchema),
    resumeSummary: rowWriter(c.resumeSummary, s.resumeSummarySchema),
    resumeNote: rowWriter(c.resumeNote, s.resumeNoteSchema),
    resumeLink: rowWriter(c.resumeLink, s.resumeLinkSchema),
    resumeLanguage: rowWriter(c.resumeLanguage, s.resumeLanguageSchema),
    resumeCertification: rowWriter(c.resumeCertification, s.resumeCertificationSchema),
    resumeVolunteer: rowWriter(c.resumeVolunteer, s.resumeVolunteerSchema),
    resumeTalk: rowWriter(c.resumeTalk, s.resumeTalkSchema),
    resumeAiChat: rowWriter(c.resumeAiChat, s.resumeAiChatSchema),
    resumeAiConversation: rowWriter(c.resumeAiConversation, s.resumeAiConversationSchema),
    resumeAiMessage: rowWriter(c.resumeAiMessage, s.resumeAiMessageSchema),
    savedProject: rowWriter(c.savedProject, s.savedProjectSchema),
    job: rowWriter(c.job, s.jobSchema),
    coverLetter: rowWriter(c.coverLetter, s.coverLetterSchema),
    applicationAnswer: rowWriter(c.applicationAnswer, s.applicationAnswerSchema),
    assistantSkill: rowWriter(c.assistantSkill, s.assistantSkillSchema),
  } satisfies Record<Exclude<keyof AppCollectionDefs, "settings">, RowWriter>;
}
