import { experienceAiClientTools } from "@/routes/_dashboard/experiences/-utils/experience-ai-tools";
import { dashboardAssistantClientTools } from "@repo/ai-chat/tools/dashboard-client-tools";
import {
  mutateCollectionClientTool,
  queryCollectionClientTool,
  searchConversationsClientTool,
} from "@repo/ai-chat/tools/local-collection-tools";

/** Every tool the bubble can execute. The server sends only the pack for the open page. */
export const pageAssistantClientTools = [
  ...dashboardAssistantClientTools,
  ...experienceAiClientTools,
  queryCollectionClientTool,
  mutateCollectionClientTool,
  searchConversationsClientTool,
];
