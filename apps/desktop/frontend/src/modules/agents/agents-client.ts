/* Typed client over the Go MCP service (internal/mcpserver): whether outside
   agents can reach this app, and what they do in it. Null slices become []. */
import { Events } from "@wailsio/runtime";
import { AgentActivity } from "../../../bindings/events";
import type { Activity } from "../../../bindings/github.com/tigawanna/crafted/apps/desktop/internal/mcpserver/models";
import * as Agents from "../../../bindings/github.com/tigawanna/crafted/apps/desktop/internal/mcpserver/service";

export type { Status as AgentServerStatus } from "../../../bindings/github.com/tigawanna/crafted/apps/desktop/internal/mcpserver/models";

export type AgentWrite = { type: string; collection: string; key: string };

/** One finished tool call. `outcome`: "done", "refused" or "finished" (the whole task). */
export type AgentCall = Omit<Activity, "writes" | "texts"> & {
  writes: AgentWrite[];
  texts: string[];
};

export const agentsClient = {
  status: () => Agents.Status(),
  setEnabled: ({ enabled }: { enabled: boolean }) => Agents.SetEnabled(enabled),
  onActivity({ listener }: { listener: (call: AgentCall) => void }) {
    return Events.On(AgentActivity, (event: { data: Activity }) =>
      listener({ ...event.data, writes: event.data.writes ?? [], texts: event.data.texts ?? [] }),
    );
  },
};
