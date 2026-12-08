/* Loaded rows as a table or a card grid, with row actions. */
import type { ResumeVolunteer } from "@repo/app-db/schemas";
import { Heart } from "lucide-react";
import { formatLocaleDate } from "@repo/utils/date-helpers";
import { formatLibraryDateRange } from "@/components/library/LibraryEntityCard";
import { LibraryEntityCard, LibraryEntityCardGrid } from "@/components/library/LibraryEntityCard";
import { ResponsiveEntityTable } from "@/components/library/ResponsiveEntityTable";
import { RowActionButtons } from "@/components/library/RowActionButtons";
import { TruncatedWithTooltip } from "@/components/library/TruncatedWithTooltip";

type VolunteerListItemsProps = {
  items: ResumeVolunteer[];
  tableView: boolean;
  onEdit: (row: ResumeVolunteer) => void;
  onDelete: (id: string) => void;
};

export function VolunteerListItems({
  items,
  tableView,
  onEdit,
  onDelete,
}: VolunteerListItemsProps) {
  return tableView ? (
    <ResponsiveEntityTable
      rows={items}
      defaultSortBy="updatedAt"
      tableClassName="table-fixed"
      columns={[
        {
          id: "role",
          header: "Role",
          headClassName: "w-[26%]",
          className: "max-w-0 w-[26%]",
          cell: (row) => (
            <span className="block truncate font-medium">{row.role || "Untitled role"}</span>
          ),
        },
        {
          id: "organization",
          header: "Organization",
          headClassName: "w-[24%]",
          className: "max-w-0 w-[24%]",
          cell: (row) =>
            row.organization ? (
              <TruncatedWithTooltip text={row.organization} />
            ) : (
              <span className="text-muted-foreground">—</span>
            ),
        },
        {
          id: "startDate",
          header: "Start",
          hideOnMobile: true,
          headClassName: "w-[12%]",
          className: "w-[12%] whitespace-nowrap",
          cell: (row) => (row.startDate ? formatLocaleDate(row.startDate) : "—"),
        },
        {
          id: "endDate",
          header: "End",
          hideOnMobile: true,
          headClassName: "w-[12%]",
          className: "w-[12%] whitespace-nowrap",
          cell: (row) => (row.endDate ? formatLocaleDate(row.endDate) : "—"),
        },
        {
          id: "updatedAt",
          header: "Updated",
          headClassName: "w-[14%]",
          className: "w-[14%] whitespace-nowrap",
          cell: (row) => formatLocaleDate(row.updatedAt),
        },
      ]}
      mobileTitle={(row) => row.role || "Untitled role"}
      mobileSubtitle={(row) => row.organization}
      dataTest="volunteers-table"
      actions={(row) => (
        <RowActionButtons onEdit={() => onEdit(row)} onDelete={() => onDelete(row.id)} />
      )}
    />
  ) : (
    <LibraryEntityCardGrid dataTest="volunteers-table">
      {items.map((row) => (
        <LibraryEntityCard
          key={row.id}
          id={row.id}
          icon={Heart}
          title={row.role}
          subtitle={row.organization}
          dateRange={formatLibraryDateRange(row.startDate, row.endDate)}
          sortOrder={row.sortOrder}
          updatedAt={row.updatedAt}
          onEdit={() => onEdit(row)}
          onDelete={() => onDelete(row.id)}
        />
      ))}
    </LibraryEntityCardGrid>
  );
}
