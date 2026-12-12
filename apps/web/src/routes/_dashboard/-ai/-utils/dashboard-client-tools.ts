import {
  getApplicationStatsToolDefinition,
  getProfileOverviewToolDefinition,
  startFirstResumeToolDefinition,
  startResumeForJobToolDefinition,
} from "@/features/agentic-tools/definitions/dashboard-definitions";
import type { DashboardToolContext } from "@/features/agentic-tools/definitions/tool-context";
import {
  askUserClientTool,
  quotePayRateClientTool,
  rankResumesForJobClientTool,
  saveJobClientTool,
} from "./client-tools";
import { getLocalApplicationStats, getLocalProfileOverview } from "./local-insight-tools";
import { startLocalFirstResume } from "./local-start-first-resume-tool";
import { startLocalResumeForJob } from "./local-start-resume-tool";

type DashboardClientToolCtx = { context: DashboardToolContext };

export const getApplicationStatsClientTool = getApplicationStatsToolDefinition.client(
  (input, ctx: DashboardClientToolCtx) => getLocalApplicationStats(ctx.context, input),
);

export const getProfileOverviewClientTool = getProfileOverviewToolDefinition.client(
  (input, ctx: DashboardClientToolCtx) => getLocalProfileOverview(ctx.context, input),
);

export const startResumeForJobClientTool = startResumeForJobToolDefinition.client(
  (input, ctx: DashboardClientToolCtx) => startLocalResumeForJob(ctx.context, input),
);

export const startFirstResumeClientTool = startFirstResumeToolDefinition.client(
  (input, ctx: DashboardClientToolCtx) => startLocalFirstResume(ctx.context, input),
);

/** The bubble's domain tools. Reads go through query_collection (plan 04-02 §3). */
export const dashboardAssistantClientTools = [
  rankResumesForJobClientTool,
  quotePayRateClientTool,
  saveJobClientTool,
  getApplicationStatsClientTool,
  getProfileOverviewClientTool,
  startResumeForJobClientTool,
  startFirstResumeClientTool,
  askUserClientTool,
];
