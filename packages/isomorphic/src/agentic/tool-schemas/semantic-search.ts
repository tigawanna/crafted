import { z } from "zod";

/**
 * Collections `semantic_search` looks in. The same list the desktop embeds
 * (apps/desktop/internal/embeddings/collections.go) and the dashboard search
 * reads; keep them in step.
 */
export const SEMANTIC_SEARCH_COLLECTIONS = [
  "resume",
  "job",
  "resumeExperience",
  "resumeExperienceBullet",
  "resumeProject",
  "resumeEducation",
  "resumeSkillGroup",
  "resumeSummary",
  "resumeTalk",
  "resumeNote",
  "coverLetter",
  "applicationAnswer",
] as const;

export type SemanticSearchCollection = (typeof SEMANTIC_SEARCH_COLLECTIONS)[number];

export const semanticSearchToolInputSchema = z.object({
  query: z
    .string()
    .trim()
    .min(2)
    .max(500)
    .describe('Plain language, e.g. "times I led a migration" or "remote Go jobs in fintech".'),
  collections: z
    .array(z.enum(SEMANTIC_SEARCH_COLLECTIONS))
    .max(12)
    .optional()
    .describe("Only search these collections. Default: all of them."),
  limit: z.number().int().min(1).max(20).optional().describe("Hits to return, 1–20. Default 10."),
});

export const semanticSearchToolOutputSchema = z.object({
  /** hybrid: meaning and words; keyword: words only (no embedding model on this device). */
  mode: z.enum(["hybrid", "keyword"]),
  hits: z.array(
    z.object({
      collection: z.string(),
      id: z.string(),
      title: z.string(),
      detail: z.string().optional(),
      /** words, meaning, or both. A hit both found is usually the best one. */
      matchedBy: z.enum(["words", "meaning", "both"]),
    }),
  ),
  note: z.string().optional(),
});

export type SemanticSearchToolInput = z.infer<typeof semanticSearchToolInputSchema>;
export type SemanticSearchToolOutput = z.infer<typeof semanticSearchToolOutputSchema>;
