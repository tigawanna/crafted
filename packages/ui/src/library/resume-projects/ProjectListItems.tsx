/* Loaded rows as a table or a card grid, with row actions. */
import type { ResumeProject } from "@repo/app-db/schemas";
import { FolderKanban } from "lucide-react";
import { formatLocaleDate } from "@repo/utils/date-helpers";
import { LibraryEntityCard, LibraryEntityCardGrid } from "@/components/library/LibraryEntityCard";
import { ResponsiveEntityTable } from "@/components/library/ResponsiveEntityTable";
import { RowActionButtons } from "@/components/library/RowActionButtons";
import { TruncatedWithTooltip } from "@/components/library/TruncatedWithTooltip";

function parseTechTags(tech: string): string[] {
  try {
    const parsed: unknown = JSON.parse(tech);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return tech
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
}

type ProjectListItemsProps = {
  items: ResumeProject[];
  tableView: boolean;
  onEdit: (row: ResumeProject) => void;
  onDelete: (id: string) => void;
};

export function ProjectListItems({ items, tableView, onEdit, onDelete }: ProjectListItemsProps) {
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
            <span className="block truncate font-medium">{row.name || "Untitled project"}</span>
          ),
        },
        {
          id: "description",
          header: "Description",
          sortable: false,
          hideOnMobile: true,
          className: "max-w-0",
          cell: (row) =>
            row.description ? (
              <TruncatedWithTooltip text={row.description} />
            ) : (
              <span className="text-muted-foreground">—</span>
            ),
        },
        {
          id: "tech",
          header: "Tech",
          sortable: false,
          hideOnMobile: true,
          className: "max-w-0",
          cell: (row) => {
            const tags = parseTechTags(row.tech);
            return tags.length > 0 ? (
              <TruncatedWithTooltip text={tags.join(" · ")} />
            ) : (
              <span className="text-muted-foreground">—</span>
            );
          },
        },
        {
          id: "updatedAt",
          header: "Updated",
          headClassName: "w-[14%]",
          className: "w-[14%] whitespace-nowrap",
          cell: (row) => formatLocaleDate(row.updatedAt),
        },
      ]}
      mobileTitle={(row) => row.name || "Untitled project"}
      mobileSubtitle={(row) => row.description}
      dataTest="resume-projects-table"
      actions={(row) => (
        <RowActionButtons onEdit={() => onEdit(row)} onDelete={() => onDelete(row.id)} />
      )}
    />
  ) : (
    <LibraryEntityCardGrid dataTest="resume-projects-table">
      {items.map((row) => {
        const tags = parseTechTags(row.tech);
        return (
          <LibraryEntityCard
            key={row.id}
            id={row.id}
            icon={FolderKanban}
            title={row.name}
            subtitle={row.description}
            body={tags.length > 0 ? tags.join(" · ") : undefined}
            sortOrder={row.sortOrder}
            updatedAt={row.updatedAt}
            onEdit={() => onEdit(row)}
            onDelete={() => onDelete(row.id)}
          />
        );
      })}
    </LibraryEntityCardGrid>
  );
}
