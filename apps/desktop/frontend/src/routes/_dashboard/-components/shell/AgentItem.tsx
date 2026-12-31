/* Status bar slot for outside agents (MCP): who is working and what they just
   did, and whether they are done. Nothing until one shows up. Clicking opens
   Follow agent and the way to the page the agent changed. */
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import {
  setFollowAgent,
  updateAgentRun,
  useAgentRun,
  useFollowAgent,
} from "@/modules/agents/follow/agent-store";
import type { AgentRun } from "@/modules/agents/follow/agent-run";
import { isShowing } from "@/modules/agents/follow/target";
import { formatLocaleDateTime } from "@repo/utils/date-helpers";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { Bot, CircleCheck } from "lucide-react";
import { useState } from "react";

function PhaseIcon({ phase }: { phase: AgentRun["phase"] }) {
  if (phase === "working") {
    return <Bot className="size-3 animate-pulse text-primary" aria-hidden />;
  }
  if (phase === "finished") return <CircleCheck className="size-3 text-success" aria-hidden />;
  return <Bot className="size-3" aria-hidden />;
}

export function AgentItem({ itemClass }: { itemClass: string }) {
  const run = useAgentRun();
  const follow = useFollowAgent();
  const navigate = useNavigate();
  const current = useLocation({ select: (location) => location.href });
  const [open, setOpen] = useState(false);
  if (run.phase === "none") return null;

  const { target } = run;
  const elsewhere = target !== null && !isShowing({ target, current });
  function show() {
    if (!target) return;
    setOpen(false);
    // Asking to see it also picks following up again.
    updateAgentRun({ change: (now) => ({ ...now, held: false, followed: target }) });
    void navigate({ href: target });
  }

  const label = run.phase === "quiet" ? "Not working right now" : run.label;
  return (
    <div className="flex min-w-0 items-center" data-test="desktop-status-agent">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={`${itemClass} min-w-0`}
            title={`${run.name}: ${run.label}`}
            data-test="desktop-status-agent-button"
          >
            <PhaseIcon phase={run.phase} />
            <span className="max-w-80 truncate" role="status">
              {run.name} · {label}
            </span>
          </button>
        </PopoverTrigger>
        <PopoverContent side="top" align="start" className="w-80 p-0">
          <div className="flex flex-col gap-1 px-3 py-2.5">
            <span className="flex items-center gap-1.5 text-sm font-medium">
              <PhaseIcon phase={run.phase} />
              {run.name}
            </span>
            <p className="text-xs text-muted-foreground">
              {run.label}, {formatLocaleDateTime(run.at)}
            </p>
          </div>
          <div className="flex items-start justify-between gap-4 border-t border-base-content/10 px-3 py-2.5">
            <label htmlFor="follow-agent" className="flex flex-col gap-0.5 text-sm">
              <span>Follow agent</span>
              <span className="text-xs text-muted-foreground">
                Opens the page an agent is changing. It waits while you type, and stops when you go
                to another page.
              </span>
            </label>
            <Switch
              id="follow-agent"
              checked={follow}
              onCheckedChange={(on) => setFollowAgent({ on })}
              data-test="follow-agent"
            />
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-base-content/10 px-3 py-2">
            <Link
              to="/settings"
              hash="agents"
              className="text-xs text-muted-foreground hover:text-base-content"
              onClick={() => setOpen(false)}
            >
              Agent settings
            </Link>
          </div>
        </PopoverContent>
      </Popover>
      {elsewhere ? (
        <Button
          variant="ghost"
          size="xs"
          className="h-5 text-[11px] text-primary"
          onClick={show}
          data-test="desktop-status-agent-show"
        >
          Show
        </Button>
      ) : null}
    </div>
  );
}
