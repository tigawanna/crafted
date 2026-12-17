import { z } from "zod";

export const MAINTENANCE_ACTIONS = [
  "sync_now",
  "reindex_embeddings",
  "pause_indexing",
  "resume_indexing",
  "set_cool_down",
  "use_embedding_model",
  "clear_performance_history",
] as const;

export type MaintenanceAction = (typeof MAINTENANCE_ACTIONS)[number];

export const runMaintenanceToolInputSchema = z
  .object({
    action: z
      .enum(MAINTENANCE_ACTIONS)
      .describe(
        "sync_now pushes and pulls now. reindex_embeddings rebuilds the search index. pause_indexing needs minutes. set_cool_down needs on. use_embedding_model needs modelId and downloads it first when missing. clear_performance_history deletes CPU and memory history.",
      ),
    minutes: z.number().int().min(5).max(240).optional().describe("pause_indexing: how long."),
    on: z.boolean().optional().describe("set_cool_down: rest between embeds to keep the CPU cool."),
    modelId: z
      .string()
      .min(1)
      .max(80)
      .optional()
      .describe("use_embedding_model: an id from get_app_status (embeddings)."),
    reason: z
      .string()
      .trim()
      .min(3)
      .max(200)
      .describe("One sentence for the approval card: why this helps, and any download size."),
  })
  .superRefine((input, ctx) => {
    const need = (field: "minutes" | "on" | "modelId") => {
      if (input[field] === undefined) {
        ctx.addIssue({ code: "custom", message: `${input.action} needs ${field}.`, path: [field] });
      }
    };
    if (input.action === "pause_indexing") need("minutes");
    if (input.action === "set_cool_down") need("on");
    if (input.action === "use_embedding_model") need("modelId");
  });

const factValue = z.union([z.string(), z.number(), z.boolean(), z.null()]);

export const runMaintenanceToolOutputSchema = z.object({
  action: z.enum(MAINTENANCE_ACTIONS),
  /** False when it started but runs on (a download, an index pass). */
  finished: z.boolean(),
  message: z.string(),
  facts: z.record(z.string(), factValue).optional(),
});

export type RunMaintenanceToolInput = z.infer<typeof runMaintenanceToolInputSchema>;
export type RunMaintenanceToolOutput = z.infer<typeof runMaintenanceToolOutputSchema>;
