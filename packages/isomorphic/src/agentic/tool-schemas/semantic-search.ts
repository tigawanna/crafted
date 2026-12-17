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
  /** Plain language: "times I led a migration", "remote Go jobs in fintech". */
  query: z.string().trim().min(2),
  /** Only these collections. Default: all of them. */
  collections: z.array(z.enum(SEMANTIC_SEARCH_COLLECTIONS)).max(12).optional(),
  limit: z.number().int().min(1).max(20).optional(),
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
