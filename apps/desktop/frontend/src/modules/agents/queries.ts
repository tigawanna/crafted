/* React Query options for Settings → Agents. */
import { queryOptions } from "@tanstack/react-query";
import { agentsClient } from "./agents-client";

export const AGENT_SERVER_KEY = ["agents", "server"];

export const agentServerQueryOptions = queryOptions({
  queryKey: AGENT_SERVER_KEY,
  queryFn: () => agentsClient.status(),
});
