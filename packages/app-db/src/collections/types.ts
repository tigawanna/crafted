/* Collection registry shape and the `AppDb` type every host's data layer must produce. */
import type { Collection } from "@tanstack/db";
import type {
  CollectionDef,
  EventSourcedDB,
  InboxEntry,
  InferState,
  OutboxEntry,
} from "event-sourced-collection";
import type {
  AppSettings,
  ApplicationAnswer,
  AssistantSkill,
  CoverLetter,
  Job,
  Resume,
  ResumeAiChat,
  ResumeAiConversation,
  ResumeAiMessage,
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
  SavedProject,
} from "../schemas";

/**
 * Collection registry keys match Drizzle table camelCase names 1:1
 * (plus `settings` for local sync prefs). Auth tables are not mirrored.
 */
export type AppCollectionDefs = {
  resume: CollectionDef<Resume, string>;

  resumeExperience: CollectionDef<ResumeExperience, string>;
  resumeExperienceBullet: CollectionDef<ResumeExperienceBullet, string>;

  resumeEducation: CollectionDef<ResumeEducation, string>;
  resumeEducationBullet: CollectionDef<ResumeEducationBullet, string>;

  resumeSkillGroup: CollectionDef<ResumeSkillGroup, string>;
  resumeSkill: CollectionDef<ResumeSkill, string>;

  resumeContact: CollectionDef<ResumeContact, string>;
  resumeProject: CollectionDef<ResumeProject, string>;
  resumeSummary: CollectionDef<ResumeSummary, string>;
  resumeNote: CollectionDef<ResumeNote, string>;
  resumeLink: CollectionDef<ResumeLink, string>;
  resumeLanguage: CollectionDef<ResumeLanguage, string>;
  resumeCertification: CollectionDef<ResumeCertification, string>;
  resumeVolunteer: CollectionDef<ResumeVolunteer, string>;
  resumeTalk: CollectionDef<ResumeTalk, string>;

  resumeAiChat: CollectionDef<ResumeAiChat, string>;
  resumeAiConversation: CollectionDef<ResumeAiConversation, string>;
  resumeAiMessage: CollectionDef<ResumeAiMessage, string>;

  savedProject: CollectionDef<SavedProject, string>;
  job: CollectionDef<Job, string>;
  coverLetter: CollectionDef<CoverLetter, string>;
  applicationAnswer: CollectionDef<ApplicationAnswer, string>;
  assistantSkill: CollectionDef<AssistantSkill, string>;
  settings: CollectionDef<AppSettings, string>;
};

/** User collections a component may query (excludes the reserved sync tables). */
export type AppCollectionName = keyof AppCollectionDefs;

/** One app collection's row type. */
export type AppRow<K extends AppCollectionName> = InferState<AppCollectionDefs[K]>;

/** The full `event-sourced-collection` database (web, memory). Host sync code uses it. */
export type EventSourcedAppDb = EventSourcedDB<AppCollectionDefs>;

/**
 * The database shared components read and write, and the only contract a host
 * must meet: every app collection, the `outbox` / `inbox` history collections
 * (squash deletes from them), `pruneSyncedEvents`, and `resetLocalReplica`
 * (wipes synced rows and the event queues without authoring events). Web and memory pass an
 * `EventSourcedAppDb`; desktop passes collections backed by Go-owned SQLite.
 * Components never know which.
 */
export type AppDb = {
  collections: { [K in AppCollectionName]: Collection<AppRow<K>, string> } & {
    outbox: Collection<OutboxEntry, string>;
    inbox: Collection<InboxEntry, string>;
  };
  pruneSyncedEvents: EventSourcedAppDb["pruneSyncedEvents"];
  resetLocalReplica: EventSourcedAppDb["resetLocalReplica"];
};
