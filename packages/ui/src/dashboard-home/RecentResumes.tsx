/* Dashboard home: start actions plus the three newest résumés. Links work in any host that mounts `/resumes`. */
import { CatIcon } from "@/components/icon/cat/CatIcon";
import { useAppDb } from "@repo/app-db/react";
import { formatLocaleDate } from "@repo/utils/date-helpers";
import { getResumeCardDisplayName } from "@repo/utils/resume-display-name";
import { useLiveQuery } from "@tanstack/react-db";
import { Link } from "@tanstack/react-router";
import { FileText, Plus, type LucideIcon } from "lucide-react";
import { ResourceCard } from "../resource-card";
import { Button } from "../ui/button";

type RecentResumesProps = {
  /** "Let's get started" card. Web opens the assistant; hosts without AI may omit it. */
  onStartFromJob?: () => void;
  /** "From scratch" card, shown when the library is empty. */
  onCreateFromScratch?: () => void;
};

function ActionCard({
  icon: Icon,
  title,
  description,
  onClick,
  dataTest,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  onClick: () => void;
  dataTest: string;
  className?: string;
}) {
  return (
    <ResourceCard dataTest={dataTest} className={className ?? "h-full"} onClick={onClick}>
      <div className="flex h-full items-start gap-3 px-4 py-4">
        <span className="bg-primary/12 text-primary grid size-9 shrink-0 place-items-center rounded-lg">
          <Icon className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 space-y-0.5">
          <p className="text-sm font-medium leading-tight">{title}</p>
          <p className="text-muted-foreground text-xs">{description}</p>
        </div>
      </div>
    </ResourceCard>
  );
}

export function RecentResumes({ onStartFromJob, onCreateFromScratch }: RecentResumesProps) {
  const db = useAppDb();
  const { data: resumes, isLoading } = useLiveQuery((q) =>
    q
      .from({ row: db.collections.resume })
      .orderBy(({ row }) => row.createdAt, "desc")
      .limit(3),
  );

  if (isLoading || !resumes) return null;
  const empty = resumes.length === 0;

  return (
    <section
      className="flex w-full flex-col gap-3"
      data-test={empty ? "dashboard-empty" : "recent-resumes"}
    >
      {!empty ? (
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold tracking-tight">Recent résumés</h2>
          <Button asChild variant="outline" size="sm">
            <Link to="/resumes">
              <FileText className="mr-1 size-4" />
              See all
            </Link>
          </Button>
        </div>
      ) : null}
      <div
        className={
          empty
            ? "mx-auto grid w-full max-w-2xl grid-cols-1 gap-3 sm:grid-cols-2"
            : "grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
        }
      >
        {onStartFromJob ? (
          <ActionCard
            icon={CatIcon}
            title="Let's get started"
            description="Post a job description to get a tailored résumé"
            onClick={onStartFromJob}
            dataTest="dashboard-open-assistant"
            className="h-full border-4 border-primary/80 bg-primary/15 hover:border-primary/80 hover:bg-primary/20"
          />
        ) : null}
        {empty && onCreateFromScratch ? (
          <ActionCard
            icon={Plus}
            title="From scratch"
            description="Starter résumé, then questions to fill it in"
            onClick={onCreateFromScratch}
            dataTest="dashboard-create-resume"
          />
        ) : null}
        {resumes.map((resume) => {
          const label = getResumeCardDisplayName(resume);
          return (
            <ResourceCard
              key={resume.id}
              dataTest={`recent-resume-${resume.id}`}
              className="h-full"
              link={
                <Link
                  to="/resumes/$resumeId"
                  params={{ resumeId: resume.id }}
                  search={{ tab: "edit" }}
                  aria-label={`Open ${label}`}
                  data-test={`recent-resume-link-${resume.id}`}
                >
                  <span className="sr-only">Open {label}</span>
                </Link>
              }
            >
              <div className="flex items-start gap-3 px-4 pt-4">
                <span className="bg-primary/12 text-primary grid size-9 shrink-0 place-items-center rounded-lg">
                  <FileText className="size-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="truncate text-sm font-medium leading-tight">{label}</p>
                  {resume.headline ? (
                    <p className="text-muted-foreground truncate text-xs">{resume.headline}</p>
                  ) : null}
                </div>
              </div>
              <div className="border-t px-4 py-2.5 text-xs text-muted-foreground mt-auto">
                Updated {formatLocaleDate(resume.updatedAt)}
              </div>
            </ResourceCard>
          );
        })}
      </div>
    </section>
  );
}
