import { z } from "zod";

/** Collections the assistant may read as flat rows. Settings are not here. */
export const QUERY_COLLECTIONS = [
  "resume",
  "resumeExperience",
  "resumeExperienceBullet",
  "resumeEducation",
  "resumeEducationBullet",
  "resumeSkillGroup",
  "resumeSkill",
  "resumeContact",
  "resumeProject",
  "resumeSummary",
  "resumeNote",
  "resumeLink",
  "resumeLanguage",
  "resumeCertification",
  "resumeVolunteer",
  "resumeTalk",
  "savedProject",
  "job",
  "coverLetter",
  "applicationAnswer",
  "assistantSkill",
] as const;

/**
 * Read-only views: one assembled record by id, nested (a résumé with its
 * sections, a job with its linked résumés). Built from the same assemblers
 * as `get_resume` / `get_job`.
 */
export const VIEW_COLLECTIONS = ["resumeView", "jobView"] as const;

/**
 * Résumés change through the résumé tools; experience bullets through the
 * experience tools. The rest of the query list can be written.
 */
export const MUTATE_COLLECTIONS = QUERY_COLLECTIONS.filter(
  (name) => name !== "resume" && name !== "resumeExperienceBullet",
);

export type QueryCollection = (typeof QUERY_COLLECTIONS)[number];
export type ViewCollection = (typeof VIEW_COLLECTIONS)[number];

export function isViewCollection(name: string): name is ViewCollection {
  return VIEW_COLLECTIONS.some((view) => view === name);
}
export type MutateCollection = (typeof MUTATE_COLLECTIONS)[number];

const scalarValue = z.union([z.string(), z.number(), z.boolean(), z.null()]);

/** One filter on a named field. `eq` is exact; `contains` is a case-insensitive substring. */
export const collectionWhereSchema = z.object({
  field: z.string().min(1),
  op: z.enum(["eq", "contains"]).optional(),
  value: scalarValue,
});

export const collectionOrderBySchema = z.object({
  field: z.string().min(1),
  direction: z.enum(["asc", "desc"]).optional(),
});

export const queryCollectionToolInputSchema = z.object({
  collection: z.enum([...QUERY_COLLECTIONS, ...VIEW_COLLECTIONS]),
  id: z.string().trim().min(1).optional(),
  keyword: z.string().optional(),
  /** Every clause must match (AND). */
  where: z.array(collectionWhereSchema).max(8).optional(),
  /** Default: most recently updated first. */
  orderBy: collectionOrderBySchema.optional(),
  /** Columns to return; `id` always comes back. Default: all. */
  fields: z.array(z.string().min(1)).max(20).optional(),
  limit: z.number().int().min(1).max(20).optional(),
  offset: z.number().int().min(0).optional(),
});

export type CollectionWhere = z.infer<typeof collectionWhereSchema>;
export type CollectionOrderBy = z.infer<typeof collectionOrderBySchema>;

export const queryCollectionToolOutputSchema = z.object({
  collection: z.enum([...QUERY_COLLECTIONS, ...VIEW_COLLECTIONS]),
  /** Flat scalar rows for collections; one nested record for a view. */
  items: z.array(z.record(z.string(), z.json())),
  total: z.number(),
  nextOffset: z.number().nullable(),
});

export const mutateCollectionToolInputSchema = z.object({
  collection: z.enum(MUTATE_COLLECTIONS),
  op: z.enum(["insert", "update", "delete"]),
  id: z.string().trim().min(1).optional(),
  /**
   * Fields for that collection, with id, userId, and timestamps left out.
   * Unknown keys fail. Update sends only the fields that change.
   */
  values: z.record(z.string(), z.union([scalarValue, z.array(z.string())])).optional(),
});

export const mutateCollectionToolOutputSchema = z.object({
  collection: z.enum(MUTATE_COLLECTIONS),
  op: z.enum(["insert", "update", "delete"]),
  id: z.string(),
  title: z.string(),
});

export const searchConversationsToolInputSchema = z.object({
  keyword: z.string().optional(),
  routeKey: z.string().optional(),
  limit: z.number().int().min(1).max(10).optional(),
  /** When set, return a short excerpt of this conversation instead of the list. */
  conversationId: z.string().optional(),
});

export const searchConversationsToolOutputSchema = z.object({
  conversations: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      routeLabel: z.string(),
      routeKey: z.string(),
      updatedAt: z.number(),
      preview: z.string(),
    }),
  ),
  excerpt: z.array(z.object({ role: z.string(), text: z.string() })).optional(),
});
