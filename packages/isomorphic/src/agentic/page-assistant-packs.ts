import type { Tool } from "@tanstack/ai";
import type { PageToolPack } from "./definitions/page-tool-pack.ts";

export type { PageToolPack } from "./definitions/page-tool-pack.ts";
import {
  mutateCollectionToolDefinition,
  queryCollectionToolDefinition,
  searchConversationsToolDefinition,
} from "./definitions/assistant-data-definitions.ts";
import { askUserToolDefinition } from "./definitions/assistant-definitions.ts";
import {
  getApplicationStatsToolDefinition,
  getProfileOverviewToolDefinition,
  startFirstResumeToolDefinition,
  startResumeForJobToolDefinition,
} from "./definitions/dashboard-definitions.ts";
import { experienceToolDefinitions } from "./definitions/experience-definitions.ts";
import {
  quotePayRateToolDefinition,
  saveJobToolDefinition,
} from "./definitions/job-definitions.ts";
import { rankResumesForJobToolDefinition } from "./definitions/resume-definitions.ts";
import { semanticSearchToolDefinition } from "./definitions/semantic-search-definitions.ts";
import { settingsToolDefinitions } from "./definitions/settings-definitions.ts";

/*
 * Each page gets the collection pair plus only its domain tools (plan 04-02
 * §3). Packs do not stack. Reads go through query_collection and its views
 * (resumeView, jobView); the list_* / get_* / search_* reads stay on the
 * résumé chat only.
 */
const collectionPair = [
  queryCollectionToolDefinition,
  mutateCollectionToolDefinition,
  // Finds rows by meaning (desktop embeddings) and words; query_collection reads them.
  semanticSearchToolDefinition,
] as const;

const libraryPack = [...collectionPair, searchConversationsToolDefinition] as const;

/** Job flow: save a posting, rank résumés, start one. Also the first-résumé intake. */
const jobPack = [
  ...collectionPair,
  saveJobToolDefinition,
  quotePayRateToolDefinition,
  rankResumesForJobToolDefinition,
  startResumeForJobToolDefinition,
  startFirstResumeToolDefinition,
  askUserToolDefinition,
  getApplicationStatsToolDefinition,
] as const;

/** Dashboard home and the résumé list: the job flow plus the profile summary. */
const resumeListPack = [...jobPack, getProfileOverviewToolDefinition] as const;

const experiencePack = [...collectionPair, ...experienceToolDefinitions] as const;

const coverLetterPack = libraryPack;

const nonePack = [searchConversationsToolDefinition] as const;

/** Settings: the app's own health and appearance, no library tools. */
const settingsPack = [...settingsToolDefinitions, askUserToolDefinition] as const;

/** Every definition the bubble can run. The server sends only the active pack. */
export const pageAssistantToolDefinitions = [
  ...resumeListPack,
  searchConversationsToolDefinition,
  ...experienceToolDefinitions,
  ...settingsToolDefinitions,
] as const;

export function toolsForPack(pack: PageToolPack): ReadonlyArray<Tool> {
  switch (pack) {
    case "experience":
      return experiencePack;
    case "job":
      return jobPack;
    case "resume-list":
      return resumeListPack;
    case "cover-letter":
      return coverLetterPack;
    case "none":
      return nonePack;
    case "settings":
      return settingsPack;
    case "library":
      return libraryPack;
  }
}
