import { z } from "zod";

/** The areas `get_app_status` reports on; a host only answers the ones it can back. */
export const APP_STATUS_AREAS = [
  "sync",
  "embeddings",
  "performance",
  "assistant",
  "appearance",
] as const;

export type AppStatusArea = (typeof APP_STATUS_AREAS)[number];

export const getAppStatusToolInputSchema = z.object({
  areas: z
    .array(z.enum(APP_STATUS_AREAS))
    .min(1)
    .max(APP_STATUS_AREAS.length)
    .optional()
    .describe(
      'Only report these areas, e.g. ["sync"] for “is my data synced?”. Default: every area this app has.',
    ),
  days: z
    .number()
    .int()
    .min(1)
    .max(30)
    .optional()
    .describe("Window for the assistant's tool-call history, in days. Default 7."),
});

const factValue = z.union([z.string(), z.number(), z.boolean(), z.null()]);

export const appStatusReportSchema = z.object({
  area: z.enum(APP_STATUS_AREAS),
  /** Plain sentences the model can repeat as they are. */
  summary: z.array(z.string()),
  /** Problems worth fixing; empty when the area is healthy. */
  issues: z.array(z.string()),
  /** The numbers behind the summary, for follow-up questions. */
  facts: z.record(z.string(), factValue),
  /** Ids and names the other settings tools take (saved themes, embedding models). */
  options: z.array(z.object({ id: z.string(), label: z.string(), detail: z.string() })).optional(),
});

export const getAppStatusToolOutputSchema = z.object({
  reports: z.array(appStatusReportSchema),
  /** Every report's issues together, sync first. */
  issues: z.array(z.string()),
  /** Areas asked for that this app does not have (the web has no local sync or embeddings). */
  unavailable: z.array(z.enum(APP_STATUS_AREAS)),
});

export type GetAppStatusToolInput = z.infer<typeof getAppStatusToolInputSchema>;
export type GetAppStatusToolOutput = z.infer<typeof getAppStatusToolOutputSchema>;
export type AppStatusReport = z.infer<typeof appStatusReportSchema>;
export type AppStatusFacts = AppStatusReport["facts"];
