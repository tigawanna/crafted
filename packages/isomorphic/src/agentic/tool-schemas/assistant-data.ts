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

/** Row ids are short generated strings; the cap only stops runaway input. */
const rowIdSchema = z.string().trim().min(1).max(128);
const fieldNameSchema = z.string().min(1).max(64);

/** One filter on a named field. `eq` is exact; `contains` is a case-insensitive substring. */
export const collectionWhereSchema = z.object({
  field: fieldNameSchema.describe("Field to match, e.g. status or company."),
  op: z
    .enum(["eq", "contains"])
    .optional()
    .describe("eq: exact match (default). contains: case-insensitive substring."),
  value: z
    .union([z.string().max(500), z.number(), z.boolean(), z.null()])
    .describe("Value to compare the field with."),
});

export const collectionOrderBySchema = z.object({
  field: fieldNameSchema.describe("Field to sort by, e.g. updatedAt."),
  direction: z.enum(["asc", "desc"]).optional().describe("Default desc."),
});

export const queryCollectionToolInputSchema = z.object({
  collection: z
    .enum([...QUERY_COLLECTIONS, ...VIEW_COLLECTIONS])
    .describe("Collection to read; resumeView and jobView are nested views that need id."),
  id: rowIdSchema.optional().describe("Read this one row."),
  keyword: z
    .string()
    .max(200)
    .optional()
    .describe("Words to find across the main text fields; every word must appear."),
  where: z
    .array(collectionWhereSchema)
    .max(8)
    .optional()
    .describe("Filters on named fields; every clause must match."),
  orderBy: collectionOrderBySchema
    .optional()
    .describe("Sort order. Default: most recently updated first."),
  fields: z
    .array(fieldNameSchema)
    .max(20)
    .optional()
    .describe(
      "Columns (or, for resumeView, sections) to return; id always comes back. Default: all.",
    ),
  limit: z.number().int().min(1).max(20).optional().describe("Rows per page, 1–20."),
  offset: z.number().int().min(0).max(10_000).optional().describe("Rows to skip; use nextOffset."),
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
  collection: z.enum(MUTATE_COLLECTIONS).describe("Collection of the row to change."),
  op: z.enum(["insert", "update", "delete"]).describe("What to do with the row."),
  id: rowIdSchema.optional().describe("The row to update or delete. Omit for insert."),
  values: z
    .record(z.string(), z.union([scalarValue, z.array(z.string())]))
    .optional()
    .describe(
      "Fields for that collection, without id, userId or timestamps. Unknown keys fail. Update sends only the fields that change.",
    ),
});

export const mutateCollectionToolOutputSchema = z.object({
  collection: z.enum(MUTATE_COLLECTIONS),
  op: z.enum(["insert", "update", "delete"]),
  id: z.string(),
  title: z.string(),
});

export const searchConversationsToolInputSchema = z.object({
  keyword: z
    .string()
    .max(200)
    .optional()
    .describe("Words to find in titles, pages and previews; every word must appear."),
  routeKey: z
    .string()
    .max(500)
    .optional()
    .describe("Only conversations started on this page (a routeKey from an earlier result)."),
  limit: z.number().int().min(1).max(10).optional().describe("How many to list, 1–10. Default 10."),
  conversationId: z
    .string()
    .max(128)
    .optional()
    .describe("Return a short excerpt of this conversation instead of the list."),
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
