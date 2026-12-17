import { DashboardMaintenanceTool } from "./MaintenanceApproval";
import { createChatUI, type MessageProps, type ToolProps } from "@tanstack/ai-react/ui";
import { cn } from "../../lib/utils";
import { AskUserQuestionCard } from "../chat/AskUserQuestionCard";
import {
  dashboardAssistantChatOptions,
  type DashboardAssistantChatOptions,
} from "./dashboard-assistant-chat-options";
import {
  DashboardMutateTool,
  DashboardStartResumeTool,
  DashboardTextPart,
  DashboardThinkingPart,
  DashboardToolCall,
  DashboardToolResultPart,
} from "./DashboardAssistantToolWidgets";

function DashboardAssistantMessage({
  message,
  Parts,
}: MessageProps<DashboardAssistantChatOptions>) {
  const isUser = message.role === "user";
  return (
    <div
      className={cn("flex w-full", isUser ? "justify-end" : "justify-start")}
      data-test={`dashboard-assistant-message-${isUser ? "user" : "assistant"}`}
    >
      <div
        className={cn(
          "flex min-w-0 flex-col gap-2 text-sm",
          isUser
            ? "max-w-[85%] rounded-2xl rounded-tr-md bg-primary/10 px-3.5 py-2.5 ring-1 ring-[color-mix(in_oklch,var(--color-primary)_30%,transparent)]"
            : "w-full",
        )}
      >
        <Parts />
      </div>
    </div>
  );
}

function DashboardAskUserTool({ part }: ToolProps<DashboardAssistantChatOptions, "ask_user">) {
  return <AskUserQuestionCard part={part} dataTest="dashboard-assistant-ask-user" />;
}

/** Every tool needs an entry. `start_resume_for_job` gets its approval as the `interrupt` prop. */
export const DashboardAssistantChatUI = createChatUI(dashboardAssistantChatOptions, {
  components: {
    layout: ({ Messages }) => <Messages />,
    message: DashboardAssistantMessage,
  },
  partsComponents: {
    text: DashboardTextPart,
    thinking: DashboardThinkingPart,
    toolResult: DashboardToolResultPart,
    fallback: () => null,
  },
  toolsComponents: {
    rank_resumes_for_job: DashboardToolCall,
    quote_pay_rate: DashboardToolCall,
    save_job: DashboardToolCall,
    get_application_stats: DashboardToolCall,
    get_profile_overview: DashboardToolCall,
    start_resume_for_job: DashboardStartResumeTool,
    start_first_resume: DashboardToolCall,
    ask_user: DashboardAskUserTool,
    query_collection: DashboardToolCall,
    mutate_collection: DashboardMutateTool,
    search_conversations: DashboardToolCall,
    semantic_search: DashboardToolCall,
    list_experience_titles: DashboardToolCall,
    list_experience_bullets: DashboardToolCall,
    update_experience_bullet: DashboardToolCall,
    move_experience_bullet: DashboardToolCall,
    delete_experience_bullet: DashboardToolCall,
    set_experience_title_bullets: DashboardToolCall,
    get_app_status: DashboardToolCall,
    set_appearance: DashboardToolCall,
    edit_custom_theme: DashboardToolCall,
    run_maintenance: DashboardMaintenanceTool,
  },
});
