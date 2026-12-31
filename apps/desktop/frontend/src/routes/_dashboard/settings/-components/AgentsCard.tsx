/* Settings → Agents: whether outside agents (MCP) can work in the open app, and
   how to connect one. */
import { CopyButton } from "@/components/ai/dashboard-assistant/tool-inspector/CopyButton";
import { Switch } from "@/components/ui/switch";
import { agentsClient } from "@/modules/agents/agents-client";
import { setFollowAgent, useFollowAgent } from "@/modules/agents/follow/agent-store";
import { AGENT_SERVER_KEY, agentServerQueryOptions } from "@/modules/agents/queries";
import { unwrapUnknownError } from "@repo/utils/errors";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { SettingsCard } from "./SettingsCard";

const rowClass =
  "flex items-start justify-between gap-4 rounded-lg p-3 ring-1 ring-base-content/10 ring-inset";

/** Quotes a path for a shell when it has anything but plain characters. */
function shellPath({ path }: { path: string }): string {
  return /^[\w./:\\-]+$/.test(path) ? path : `"${path}"`;
}

export function AgentsCard() {
  const { data: server } = useQuery(agentServerQueryOptions);
  const follow = useFollowAgent();
  const save = useMutation({
    mutationFn: (enabled: boolean) => agentsClient.setEnabled({ enabled }),
    onError(error: unknown) {
      toast.error("Could not change this", { description: unwrapUnknownError(error).message });
    },
    meta: { invalidates: [AGENT_SERVER_KEY] },
  });
  // Show the choice being saved straight away, not after the round trip.
  const enabled = save.isPending ? save.variables : (server?.enabled ?? true);
  const command = `claude mcp add cravfted -- ${shellPath({ path: server?.command ?? "cravfted" })} mcp`;

  return (
    <SettingsCard
      id="agents"
      title="Outside agents"
      description="Let Claude Code and other agents you run read and edit your library. Only programs on this computer can connect."
    >
      <div className={rowClass}>
        <label htmlFor="agents-enabled" className="flex flex-col gap-0.5 text-sm">
          <span>Work in the open app</span>
          <span className="text-xs text-muted-foreground">
            You see an agent&apos;s edits as it makes them. When this is off, a connected agent can
            still edit your library, but the window shows it a moment later and can&apos;t follow
            along.
          </span>
          {server?.forced ? (
            <span className="text-xs text-warning">
              Set by the CRAVFTED_MCP environment variable.
            </span>
          ) : null}
          {server?.error ? (
            <span className="text-xs text-error" data-test="agents-error">
              Not running: {server.error}. Another program may be using the port.
            </span>
          ) : null}
        </label>
        <Switch
          id="agents-enabled"
          checked={enabled}
          disabled={!server || server.forced}
          onCheckedChange={(next) => save.mutate(next)}
          data-test="agents-enabled"
        />
      </div>

      <div className={rowClass}>
        <label htmlFor="agents-follow" className="flex flex-col gap-0.5 text-sm">
          <span>Follow agent</span>
          <span className="text-xs text-muted-foreground">
            Opens the page an agent is changing. It waits while you type, and stops when you go to
            another page.
          </span>
        </label>
        <Switch
          id="agents-follow"
          checked={follow}
          onCheckedChange={(on) => setFollowAgent({ on })}
          data-test="agents-follow"
        />
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-sm">Connect Claude Code</span>
        <CommandLine text={command} title="Copy the command" />
        <p className="text-xs text-muted-foreground">
          Run it once in a terminal. It works whether or not the app is open. Other agents can use
          the address below while the app is open.
        </p>
        {server ? <CommandLine text={server.url} title="Copy the address" /> : null}
      </div>
    </SettingsCard>
  );
}

function CommandLine({ text, title }: { text: string; title: string }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-md bg-base-200 py-1 pr-1 pl-3">
      <code className="min-w-0 text-xs break-all">{text}</code>
      <CopyButton text={text} title={title} />
    </div>
  );
}
