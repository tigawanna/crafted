/**
 * Prints the static tool baseline for every dashboard pack and the résumé
 * chat as a markdown table (plan 04-02 §1). Run: `pnpm --dir packages/ai-chat tool-baseline`.
 */
import { chatToolDefinitions } from "@repo/isomorphic/agentic/definitions/chat-tool-definitions";
import { pageToolPacks } from "@repo/isomorphic/agentic/definitions/page-tool-pack";
import { toolsForPack } from "@repo/isomorphic/agentic/page-assistant-packs";
import { toolBaseline } from "../src/agent/tool-baseline.ts";

const rows = [
  ...pageToolPacks.map((pack) => ({ name: `dashboard: ${pack}`, tools: toolsForPack(pack) })),
  { name: "résumé chat", tools: chatToolDefinitions },
];

console.log(
  "| Agent | Tools | Eager | Lazy | First call: tools | First call: bytes | All schemas: bytes |",
);
console.log("| --- | --: | --: | --: | --: | --: | --: |");
for (const row of rows) {
  const b = toolBaseline({ tools: row.tools });
  console.log(
    `| ${row.name} | ${b.tools} | ${b.eager} | ${b.lazy} | ${b.firstCallTools} | ${b.firstCallBytes} | ${b.allSchemaBytes} |`,
  );
}
