/* Builds the desktop AppDb over the Go store: one Go-backed collection per app
   collection plus the history collections. */
import { appCollectionConfigs } from "@repo/app-db/collections/configs";
import type { AppDb } from "@repo/app-db/collections/types";
import { createGoCollection } from "./go-collection";
import { createHistoryCollections } from "./history-collections";
import { applySyncPreference, syncOnSignIn } from "./sync-preference";
import { goStoreClient, type StoreClient } from "./store-client";

export async function openGoAppDb({
  client = goStoreClient,
}: { client?: StoreClient } = {}): Promise<AppDb> {
  await client.open(
    Object.entries(appCollectionConfigs).map(([id, config]) => ({
      id,
      localOnly: "localOnly" in config && config.localOnly === true,
    })),
  );
  const collections: AppDb["collections"] = {
    resume: createGoCollection({ name: "resume", client }),
    resumeExperience: createGoCollection({ name: "resumeExperience", client }),
    resumeExperienceBullet: createGoCollection({ name: "resumeExperienceBullet", client }),
    resumeEducation: createGoCollection({ name: "resumeEducation", client }),
    resumeEducationBullet: createGoCollection({ name: "resumeEducationBullet", client }),
    resumeSkillGroup: createGoCollection({ name: "resumeSkillGroup", client }),
    resumeSkill: createGoCollection({ name: "resumeSkill", client }),
    resumeContact: createGoCollection({ name: "resumeContact", client }),
    resumeProject: createGoCollection({ name: "resumeProject", client }),
    resumeSummary: createGoCollection({ name: "resumeSummary", client }),
    resumeNote: createGoCollection({ name: "resumeNote", client }),
    resumeLink: createGoCollection({ name: "resumeLink", client }),
    resumeLanguage: createGoCollection({ name: "resumeLanguage", client }),
    resumeCertification: createGoCollection({ name: "resumeCertification", client }),
    resumeVolunteer: createGoCollection({ name: "resumeVolunteer", client }),
    resumeTalk: createGoCollection({ name: "resumeTalk", client }),
    resumeAiChat: createGoCollection({ name: "resumeAiChat", client }),
    resumeAiConversation: createGoCollection({ name: "resumeAiConversation", client }),
    // Messages are the one large, isolated collection: live queries load their own rows.
    resumeAiMessage: createGoCollection({ name: "resumeAiMessage", client, mode: "on-demand" }),
    savedProject: createGoCollection({ name: "savedProject", client }),
    job: createGoCollection({ name: "job", client }),
    coverLetter: createGoCollection({ name: "coverLetter", client }),
    applicationAnswer: createGoCollection({ name: "applicationAnswer", client }),
    assistantSkill: createGoCollection({ name: "assistantSkill", client }),
    settings: createGoCollection({ name: "settings", client }),
    ...createHistoryCollections({ client }),
  };
  // Shared code reads `.toArray` / `.get()` synchronously, so eager collections load first.
  await Promise.all(Object.values(collections).map((collection) => collection.preload()));
  const db: AppDb = {
    collections,
    // Go keeps its pull cursor in es_syncmeta and forgets events through the
    // history collections, so there is nothing to prune before a squash.
    pruneSyncedEvents: async () => ({ outbox: 0, inbox: 0 }),
    // Go always discards unpushed events here (there is no "refuse if
    // pending" mode on desktop) and keeps settings, which are local-only.
    resetLocalReplica: async () => {
      const result = await client.resetLocalData();
      return { deferred: false, ...result };
    },
  };
  await applySyncPreference({ db, client });
  syncOnSignIn({ client });
  return db;
}
