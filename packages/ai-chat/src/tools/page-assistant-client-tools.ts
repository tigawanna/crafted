import { experienceAiClientTools } from "./experience-ai-tools";
import { dashboardAssistantClientTools } from "@repo/ai-chat/tools/dashboard-client-tools";
import {
  mutateCollectionClientTool,
  queryCollectionClientTool,
  searchConversationsClientTool,
} from "@repo/ai-chat/tools/local-collection-tools";
import { semanticSearchClientTool } from "./semantic-search/semantic-search-tool";
import { settingsClientTools } from "./app-settings/settings-client-tools";

/** Every tool the bubble can execute. The server sends only the pack for the open page. */
export const pageAssistantClientTools = [
  ...dashboardAssistantClientTools,
  ...experienceAiClientTools,
  queryCollectionClientTool,
  mutateCollectionClientTool,
  searchConversationsClientTool,
  semanticSearchClientTool,
  ...settingsClientTools,
];
