/* Index builders shared by the collection configs. */
import { BasicIndex } from "@tanstack/db";

export const byId = <T extends { id: string }>(name = "by-id") => ({
  select: (row: T) => row.id,
  indexType: BasicIndex,
  name,
});

export const byUserId = <T extends { userId?: string | null }>(name = "by-user") => ({
  select: (row: T) => row.userId,
  indexType: BasicIndex,
  name,
});

export const byResumeId = <T extends { resumeId: string }>(name = "by-resume") => ({
  select: (row: T) => row.resumeId,
  indexType: BasicIndex,
  name,
});

/** List routes `orderBy(updatedAt).limit(n)`; without it TanStack DB loads every row. */
export const byUpdatedAt = <T extends { updatedAt: number }>(name = "by-updated") => ({
  select: (row: T) => row.updatedAt,
  indexType: BasicIndex,
  name,
});

/** Dashboard recent résumés: `orderBy(createdAt).limit(n)`. */
export const byCreatedAt = <T extends { createdAt: number }>(name = "by-created") => ({
  select: (row: T) => row.createdAt,
  indexType: BasicIndex,
  name,
});

export const libraryIndexes = <
  T extends { id: string; userId?: string | null; updatedAt: number },
>() => [byId<T>(), byUserId<T>(), byUpdatedAt<T>()];
