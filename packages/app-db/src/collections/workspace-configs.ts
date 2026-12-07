/* Keys and indexes for AI chat, job search, and local settings tables. */
import { BasicIndex } from "@tanstack/db";
import type {
  ApplicationAnswer,
  AssistantSkill,
  CoverLetter,
  Job,
  ResumeAiChat,
  ResumeAiConversation,
  ResumeAiMessage,
  SavedProject,
} from "../schemas";
import { byId, byResumeId, byUpdatedAt, byUserId, libraryIndexes } from "./indexes";
import type { AppCollectionDefs } from "./types";

type WorkspaceKeys =
  | "resumeAiChat"
  | "resumeAiConversation"
  | "resumeAiMessage"
  | "savedProject"
  | "job"
  | "coverLetter"
  | "applicationAnswer"
  | "assistantSkill"
  | "settings";

export const workspaceCollectionConfigs: Pick<AppCollectionDefs, WorkspaceKeys> = {
  resumeAiChat: {
    getKey: (row) => row.id,
    localOnly: true,
    indexes: [byId<ResumeAiChat>(), byUserId<ResumeAiChat>(), byResumeId<ResumeAiChat>()],
  },
  resumeAiConversation: {
    getKey: (row) => row.id,
    localOnly: true,
    indexes: [
      byId<ResumeAiConversation>(),
      byUserId<ResumeAiConversation>(),
      byResumeId<ResumeAiConversation>(),
      byUpdatedAt<ResumeAiConversation>(),
    ],
  },
  resumeAiMessage: {
    getKey: (row) => row.id,
    localOnly: true,
    indexes: [
      byId<ResumeAiMessage>(),
      { select: (r) => r.conversationId, indexType: BasicIndex, name: "by-conversation" },
      { select: (r) => r.messageId, indexType: BasicIndex, name: "by-message-id" },
      { select: (r) => r.position, indexType: BasicIndex, name: "by-position" },
    ],
  },

  savedProject: {
    getKey: (row) => row.id,
    indexes: libraryIndexes<SavedProject>(),
  },

  job: {
    getKey: (row) => row.id,
    indexes: [
      byId<Job>(),
      byUserId<Job>(),
      { select: (r) => r.status, indexType: BasicIndex, name: "by-status" },
      byUpdatedAt<Job>(),
    ],
  },

  coverLetter: {
    getKey: (row) => row.id,
    indexes: [
      byId<CoverLetter>(),
      byUserId<CoverLetter>(),
      { select: (r) => r.resumeId, indexType: BasicIndex, name: "by-resume" },
      byUpdatedAt<CoverLetter>(),
    ],
  },

  applicationAnswer: {
    getKey: (row) => row.id,
    indexes: [
      byId<ApplicationAnswer>(),
      byUserId<ApplicationAnswer>(),
      { select: (r) => r.jobId, indexType: BasicIndex, name: "by-job" },
      { select: (r) => r.resumeId, indexType: BasicIndex, name: "by-resume" },
      byUpdatedAt<ApplicationAnswer>(),
    ],
  },

  assistantSkill: {
    getKey: (row) => row.id,
    indexes: [byId<AssistantSkill>(), byUserId<AssistantSkill>(), byUpdatedAt<AssistantSkill>()],
  },

  settings: {
    getKey: (row) => row.id,
    localOnly: true,
  },
};
