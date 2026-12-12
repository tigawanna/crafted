/* A tab's label: the record's own name for detail pages (résumé, job, …), read
   live from the local database so renames show up in the tab straight away. */
import { useAppDb } from "@repo/app-db/react";
import { eq } from "@tanstack/db";
import { useLiveQuery } from "@tanstack/react-db";
import type { TabDescription, TabEntity } from "./tab-labels";

function ResumeName({ id }: { id: string }) {
  const db = useAppDb();
  const { data } = useLiveQuery(
    (q) => q.from({ row: db.collections.resume }).where(({ row }) => eq(row.id, id)),
    [id],
  );
  return data?.[0]?.name || null;
}

function JobName({ id }: { id: string }) {
  const db = useAppDb();
  const { data } = useLiveQuery(
    (q) => q.from({ row: db.collections.job }).where(({ row }) => eq(row.id, id)),
    [id],
  );
  const job = data?.[0];
  if (!job) return null;
  return job.title ? `${job.title} · ${job.company}` : job.company;
}

function CoverLetterName({ id }: { id: string }) {
  const db = useAppDb();
  const { data } = useLiveQuery(
    (q) => q.from({ row: db.collections.coverLetter }).where(({ row }) => eq(row.id, id)),
    [id],
  );
  return data?.[0]?.title || null;
}

function ExperienceName({ id }: { id: string }) {
  const db = useAppDb();
  const { data } = useLiveQuery(
    (q) => q.from({ row: db.collections.resumeExperience }).where(({ row }) => eq(row.id, id)),
    [id],
  );
  const experience = data?.[0];
  return experience ? `${experience.role} · ${experience.company}` : null;
}

function AssistantSkillName({ id }: { id: string }) {
  const db = useAppDb();
  const { data } = useLiveQuery(
    (q) => q.from({ row: db.collections.assistantSkill }).where(({ row }) => eq(row.id, id)),
    [id],
  );
  return data?.[0]?.name || null;
}

function EntityName({ entity }: { entity: TabEntity }) {
  switch (entity.kind) {
    case "resume":
      return <ResumeName id={entity.id} />;
    case "job":
      return <JobName id={entity.id} />;
    case "coverLetter":
      return <CoverLetterName id={entity.id} />;
    case "experience":
      return <ExperienceName id={entity.id} />;
    case "assistantSkill":
      return <AssistantSkillName id={entity.id} />;
  }
}

export function TabTitle({ description }: { description: TabDescription }) {
  return (
    <span className="truncate">
      {description.entity ? (
        <span
          data-fallback={description.title}
          className="empty:before:content-[attr(data-fallback)]"
        >
          <EntityName entity={description.entity} />
        </span>
      ) : (
        description.title
      )}
      {description.suffix ? (
        <span className="text-base-content/50"> · {description.suffix}</span>
      ) : null}
    </span>
  );
}
