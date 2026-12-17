import { Button } from "../../ui/button";
import type { ToolProps } from "@tanstack/ai-react/ui";
import { Wrench } from "lucide-react";
import { DashboardToolCall } from "./DashboardAssistantToolWidgets";
import type { DashboardAssistantChatOptions } from "./dashboard-assistant-chat-options";

const ACTION_LABEL = {
  sync_now: "Sync now",
  reindex_embeddings: "Rebuild the search index",
  pause_indexing: "Pause indexing",
  resume_indexing: "Resume indexing",
  set_cool_down: "Change the indexing cool-down",
  use_embedding_model: "Switch embedding model",
  clear_performance_history: "Clear performance history",
} as const;

/** What exactly runs, in words, beside the model's reason. */
function actionDetail({
  args,
}: {
  args: { action: keyof typeof ACTION_LABEL; minutes?: number; on?: boolean; modelId?: string };
}) {
  switch (args.action) {
    case "pause_indexing":
      return `For ${args.minutes ?? "?"} minutes.`;
    case "set_cool_down":
      return args.on ? "Turn it on." : "Turn it off.";
    case "use_embedding_model":
      return `Model: ${args.modelId ?? "?"}. Downloads it first if it is not on this device.`;
    case "clear_performance_history":
      return "Deletes the stored CPU and memory history and spikes. This cannot be undone.";
    default:
      return null;
  }
}

/** Asks before an upkeep action (sync, index, model, history) runs. */
export function DashboardMaintenanceTool({
  part,
  result,
  interrupt,
}: ToolProps<DashboardAssistantChatOptions, "run_maintenance">) {
  if (!interrupt) return <DashboardToolCall part={part} result={result} />;
  const args = interrupt.originalArgs;
  const busy = interrupt.status !== "pending" && interrupt.status !== "error";
  const detail = actionDetail({ args });
  return (
    <div
      className="flex flex-col gap-3 rounded-xl p-3 ring-1 ring-primary/40"
      data-test="dashboard-assistant-approval"
    >
      <div className="flex flex-col gap-1">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <Wrench className="size-4 shrink-0 text-primary" aria-hidden />
          {ACTION_LABEL[args.action]}
        </p>
        <p className="text-xs text-muted-foreground">{args.reason}</p>
        {detail ? <p className="text-xs">{detail}</p> : null}
      </div>
      {interrupt.errors[0] ? (
        <p className="text-xs text-destructive">{interrupt.errors[0].message}</p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => interrupt.resolveInterrupt(false)}
          data-test="dashboard-assistant-approval-deny"
        >
          Deny
        </Button>
        <Button
          size="sm"
          disabled={busy}
          onClick={() => interrupt.resolveInterrupt(true)}
          data-test="dashboard-assistant-approval-approve"
        >
          Approve
        </Button>
      </div>
    </div>
  );
}
