/**
 * What the inspector shows per tool: the definition the model is sent
 * (name, description, JSON Schema) and the page-side executor that runs it,
 * if there is one. Executors come from the chat being inspected, because the
 * dashboard and the résumé chat implement some same-named tools differently.
 */
import {
  pageAssistantToolDefinitions,
  toolsForPack,
  type PageToolPack,
} from "@repo/isomorphic/agentic/page-assistant-packs";
import { convertSchemaToJsonSchema, type AnyClientTool, type Tool } from "@tanstack/ai";
import { pageAssistantClientTools } from "../page-assistant-client-tools.ts";
import { extraToolDefinitions } from "./extra-tools.ts";

export type ToolJsonSchema = NonNullable<ReturnType<typeof convertSchemaToJsonSchema>>;

export type InspectedTool = {
  name: string;
  title: string;
  description: string;
  inputSchema: ToolJsonSchema | null;
  outputSchema: ToolJsonSchema | null;
  readOnly: boolean;
  needsApproval: boolean;
  lazy: boolean;
  /**
   * pack: the page sends it. attached: sent only because the inspector
   * attached it. available: another page's tool, not sent here.
   */
  origin: "pack" | "attached" | "available";
  executor: AnyClientTool | undefined;
};

function metadataTitle({ metadata }: { metadata: Record<string, unknown> | undefined }) {
  const title = metadata?.title;
  return typeof title === "string" ? title : "";
}

function readOnlyHint({ metadata }: { metadata: Record<string, unknown> | undefined }) {
  const annotations = metadata?.annotations;
  if (typeof annotations !== "object" || annotations === null) return false;
  return "readOnlyHint" in annotations && annotations.readOnlyHint === true;
}

function jsonSchema({ schema }: { schema: Tool["inputSchema"] }) {
  try {
    return convertSchemaToJsonSchema(schema) ?? null;
  } catch {
    return null;
  }
}

const dashboardExecutors: ReadonlyArray<AnyClientTool> = pageAssistantClientTools;

export function describeTool({
  tool,
  origin,
  executors = dashboardExecutors,
}: {
  tool: Tool;
  origin: InspectedTool["origin"];
  executors?: ReadonlyArray<AnyClientTool>;
}): InspectedTool {
  return {
    name: tool.name,
    title: metadataTitle({ metadata: tool.metadata }),
    description: tool.description,
    inputSchema: jsonSchema({ schema: tool.inputSchema }),
    outputSchema: jsonSchema({ schema: tool.outputSchema }),
    readOnly: readOnlyHint({ metadata: tool.metadata }),
    needsApproval: tool.needsApproval === true,
    lazy: tool.lazy === true,
    origin,
    executor: executors.find((executor) => executor.name === tool.name),
  };
}

/** Every tool the model gets on this page, then every other tool it could be given. */
export function inspectPageTools({
  pack,
  attached,
}: {
  pack: PageToolPack;
  attached: ReadonlyArray<string>;
}) {
  const packTools = toolsForPack(pack);
  const others = extraToolDefinitions({
    pack,
    names: pageAssistantToolDefinitions.map((tool) => tool.name),
  });
  return {
    page: packTools.map((tool) => describeTool({ tool, origin: "pack" })),
    others: others.map((tool) =>
      describeTool({ tool, origin: attached.includes(tool.name) ? "attached" : "available" }),
    ),
  };
}

/** The tools one chat sends, then the ones it could be given, described for the inspector. */
export function inspectTools({
  sent,
  others,
  executors,
  attached,
}: {
  sent: ReadonlyArray<Tool>;
  others: ReadonlyArray<Tool>;
  executors: ReadonlyArray<AnyClientTool>;
  attached: ReadonlyArray<string>;
}) {
  return {
    page: sent.map((tool) =>
      describeTool({
        tool,
        executors,
        origin: attached.includes(tool.name) ? "attached" : "pack",
      }),
    ),
    others: others.map((tool) => describeTool({ tool, executors, origin: "available" })),
  };
}
