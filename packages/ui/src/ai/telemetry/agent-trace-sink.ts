/**
 * Lets a host app collect agent run traces (packages/ai-chat agent trace
 * middleware). The desktop registers a sink that stores them through Go;
 * the web app registers none, so nothing is recorded there.
 */
export { setAgentTraceSink } from "@repo/ai-chat/agent/trace/sink";
export type { AgentRunTrace, AgentTraceSink } from "@repo/ai-chat/agent/trace/types";
