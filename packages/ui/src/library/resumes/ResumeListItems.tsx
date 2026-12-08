/* Loaded rows as a table or a card grid, with row actions. */
import type { Resume } from "@repo/app-db/schemas";
import { getResumeCardDisplayName } from "@repo/utils/resume-display-name";
import { formatLocaleDate } from "@repo/utils/date-helpers";
import { FileText } from "lucide-react";
import { LibraryEntityCard, LibraryEntityCardGrid } from "@/components/library/LibraryEntityCard";
import { ResponsiveEntityTable } from "@/components/library/ResponsiveEntityTable";
import { RowActionButtons } from "@/components/library/RowActionButtons";
import { TruncatedWithTooltip } from "@/components/library/TruncatedWithTooltip";
import { useNavigate } from "@tanstack/react-router";

type ResumeListItemsProps = {
  items: Resume[];
  tableView: boolean;
  onEdit: (row: Resume) => void;
  onDelete: (id: string) => void;
  onClone: (id: string) => void;
};

export function ResumeListItems({
  items,
  tableView,
  onEdit,
  onDelete,
  onClone,
}: ResumeListItemsProps) {
  const navigate = useNavigate();
  return tableView ? (
    <ResponsiveEntityTable
      rows={items}
      defaultSortBy="updatedAt"
      tableClassName="table-fixed"
      columns={[
        {
          id: "name",
          header: "Name",
          headClassName: "w-[30%]",
          className: "max-w-0 w-[30%]",
          cell: (row) => (
            <span className="block truncate font-medium">{getResumeCardDisplayName(row)}</span>
          ),
        },
        {
          id: "headline",
          header: "Headline",
          headClassName: "w-[24%]",
          className: "max-w-0 w-[24%]",
          cell: (row) =>
            row.headline ? (
              <TruncatedWithTooltip text={row.headline} />
            ) : (
              <span className="text-muted-foreground">—</span>
            ),
        },
        {
          id: "fullName",
          header: "Full Name",
          hideOnMobile: true,
          headClassName: "w-[20%]",
          className: "max-w-0 w-[20%]",
          cell: (row) =>
            row.fullName ? (
              <TruncatedWithTooltip text={row.fullName} />
            ) : (
              <span className="text-muted-foreground">—</span>
            ),
        },
        {
          id: "updatedAt",
          header: "Updated",
          headClassName: "w-[14%]",
          className: "w-[14%] whitespace-nowrap",
          cell: (row) => formatLocaleDate(row.updatedAt),
        },
      ]}
      mobileTitle={(row) => getResumeCardDisplayName(row)}
      mobileSubtitle={(row) => row.headline}
      dataTest="resumes-table"
      actions={(row) => (
        <RowActionButtons
          onEdit={() => onEdit(row)}
          onDelete={() => onDelete(row.id)}
          onClone={() => onClone(row.id)}
          onNavigateToDetails={() =>
            void navigate({
              to: "/resumes/$resumeId",
              params: { resumeId: row.id },
              search: { tab: "edit" },
            })
          }
        />
      )}
    />
  ) : (
    <LibraryEntityCardGrid dataTest="resumes-table">
      {items.map((row) => (
        <LibraryEntityCard
          key={row.id}
          id={row.id}
          icon={FileText}
          title={getResumeCardDisplayName(row)}
          subtitle={row.headline}
          identity={row.fullName}
          updatedAt={row.updatedAt}
          onClick={() =>
            void navigate({
              to: "/resumes/$resumeId",
              params: { resumeId: row.id },
              search: { tab: "edit" },
            })
          }
          onEdit={() => onEdit(row)}
          onDelete={() => onDelete(row.id)}
          onClone={() => onClone(row.id)}
          onNavigateToDetails={() =>
            void navigate({
              to: "/resumes/$resumeId",
              params: { resumeId: row.id },
              search: { tab: "edit" },
            })
          }
        />
      ))}
    </LibraryEntityCardGrid>
  );
}
