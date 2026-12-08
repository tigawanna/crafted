/* Loaded jobs as cards or a table, with edit and delete actions. */
import { JOB_STATUS_LABELS, jobListLabel } from "@repo/app-db/rows/jobs/job-rows";
import type { Job } from "@repo/app-db/schemas";
import { formatLocaleDate } from "@repo/utils/date-helpers";
import { Link } from "@tanstack/react-router";
import { Badge } from "../../ui/badge";
import { ResponsiveEntityTable } from "../ResponsiveEntityTable";
import { RowActionButtons } from "../RowActionButtons";
import { TruncatedWithTooltip } from "../TruncatedWithTooltip";
import { JobCard, jobPayDisplay } from "./JobCard";

type JobListItemsProps = {
  items: Job[];
  view: "cards" | "table";
  onEdit: (row: Job) => void;
  onDelete: (id: string) => void;
};

export function JobListItems({ items, view, onEdit, onDelete }: JobListItemsProps) {
  return view === "cards" ? (
    <div data-test="jobs-table" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((row) => (
        <JobCard
          key={row.id}
          job={row}
          onEdit={() => onEdit(row)}
          onDelete={() => onDelete(row.id)}
        />
      ))}
    </div>
  ) : (
    <ResponsiveEntityTable
      rows={items}
      tableClassName="table-fixed"
      defaultSortBy="updatedAt"
      columns={[
        {
          id: "title",
          header: "Company / title",
          headClassName: "w-[30%]",
          className: "max-w-0 w-[30%]",
          cell: (row) => (
            <Link
              to="/jobs/$jobId"
              params={{ jobId: row.id }}
              className="block truncate font-medium hover:underline"
              data-test={`job-table-link-${row.id}`}
            >
              {jobListLabel(row)}
            </Link>
          ),
        },
        {
          id: "status",
          header: "Status",
          headClassName: "w-[12%]",
          className: "w-[12%]",
          cell: (row) => (
            <Badge variant={row.status === "applied" ? "default" : "secondary"}>
              {JOB_STATUS_LABELS[row.status]}
            </Badge>
          ),
        },
        {
          id: "pay",
          header: "Pay",
          sortable: false,
          hideOnMobile: true,
          className: "whitespace-nowrap",
          cell: (row) => jobPayDisplay(row) ?? <span className="text-muted-foreground">—</span>,
        },
        {
          id: "location",
          header: "Location",
          hideOnMobile: true,
          className: "max-w-0",
          cell: (row) => (row.location ? <TruncatedWithTooltip text={row.location} /> : null),
        },
        {
          id: "updatedAt",
          header: "Updated",
          headClassName: "w-[14%]",
          className: "w-[14%] whitespace-nowrap",
          cell: (row) => formatLocaleDate(row.updatedAt),
        },
      ]}
      mobileTitle={(row) => jobListLabel(row)}
      mobileSubtitle={(row) => formatLocaleDate(row.updatedAt)}
      dataTest="jobs-table"
      actions={(row) => (
        <RowActionButtons onEdit={() => onEdit(row)} onDelete={() => onDelete(row.id)} />
      )}
    />
  );
}
