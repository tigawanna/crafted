/**
 * Connections for the two assistants. The agent loop runs in this page
 * (`@repo/ai-chat`) with the user's own key, straight to the model provider:
 * no sign-in, premium or credit check, and no call to Nest. Only sync talks
 * to our backend. Plan: docs/desktop/04-01-local-ai-in-browser.md.
 */
import {
  localDashboardConnection,
  localResumeConnection,
} from "@repo/ai-chat/client/local-connections";

type ConnectionOptions = { getUserId: () => string };

export function resumeChatConnection({ getUserId }: ConnectionOptions) {
  return localResumeConnection({ getUserId });
}

export function dashboardChatConnection({ getUserId }: ConnectionOptions) {
  return localDashboardConnection({ getUserId });
}
