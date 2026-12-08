/* Loaded rows as a table or a card grid, with row actions. */
import type { ResumeEducation } from "@repo/app-db/schemas";
import { GraduationCap } from "lucide-react";
import { formatLocaleDate } from "@repo/utils/date-helpers";
import { ResponsiveEntityTable } from "@/components/library/ResponsiveEntityTable";
import { RowActionButtons } from "@/components/library/RowActionButtons";
import { TruncatedWithTooltip } from "@/components/library/TruncatedWithTooltip";
import {
  formatLibraryDateRange,
  LibraryEntityCard,
  LibraryEntityCardGrid,
} from "@/components/library/LibraryEntityCard";

type EducationListItemsProps = {
  items: ResumeEducation[];
  tableView: boolean;
  onEdit: (row: ResumeEducation) => void;
  onDelete: (id: string) => void;
};

export function EducationListItems({
  items,
  tableView,
  onEdit,
  onDelete,
}: EducationListItemsProps) {
  return tableView ? (
    <ResponsiveEntityTable
      rows={items}
      defaultSortBy="updatedAt"
      tableClassName="table-fixed"
      columns={[
        {
          id: "school",
          header: "School",
          headClassName: "w-[30%]",
          className: "max-w-0 w-[30%]",
          cell: (row) => (
            <span className="block truncate font-medium">{row.school || "Untitled entry"}</span>
          ),
        },
        {
          id: "degree",
          header: "Qualification",
          hideOnMobile: true,
          className: "max-w-0",
          cell: (row) => {
            const qualification = [row.degree, row.field].filter(Boolean).join(" in ");
            return qualification ? (
              <TruncatedWithTooltip text={qualification} />
            ) : (
              <span className="text-muted-foreground">—</span>
            );
          },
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
      mobileTitle={(row) => row.school || "Untitled entry"}
      mobileSubtitle={(row) => formatLibraryDateRange(row.startDate, row.endDate)}
      dataTest="education-table"
      actions={(row) => (
        <RowActionButtons onEdit={() => onEdit(row)} onDelete={() => onDelete(row.id)} />
      )}
    />
  ) : (
    <LibraryEntityCardGrid dataTest="education-table">
      {items.map((row) => (
        <LibraryEntityCard
          key={row.id}
          id={row.id}
          icon={GraduationCap}
          title={row.school}
          subtitle={[row.degree, row.field].filter(Boolean).join(" in ")}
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
