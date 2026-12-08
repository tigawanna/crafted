/* Loaded rows as a table or a card grid, with row actions. */
import type { ResumeSkill, ResumeSkillGroup } from "@repo/app-db/schemas";
import { Wrench } from "lucide-react";
import { formatLocaleDate } from "@repo/utils/date-helpers";
import { LibraryEntityCard, LibraryEntityCardGrid } from "@/components/library/LibraryEntityCard";
import { ResponsiveEntityTable } from "@/components/library/ResponsiveEntityTable";
import { RowActionButtons } from "@/components/library/RowActionButtons";
import { TruncatedWithTooltip } from "@/components/library/TruncatedWithTooltip";

export type SkillGroupRow = ResumeSkillGroup & { skills: ResumeSkill[] };

type SkillGroupListItemsProps = {
  items: SkillGroupRow[];
  tableView: boolean;
  onEdit: (row: SkillGroupRow) => void;
  onDelete: (id: string) => void;
};

export function SkillGroupListItems({
  items,
  tableView,
  onEdit,
  onDelete,
}: SkillGroupListItemsProps) {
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
            <span className="block truncate font-medium">{row.name || "Untitled group"}</span>
          ),
        },
        {
          id: "skills",
          header: "Skills",
          sortable: false,
          hideOnMobile: true,
          className: "max-w-0",
          cell: (row) => {
            const joined =
              row.skills.length > 0 ? row.skills.map((skill) => skill.name).join(", ") : "";
            return joined ? (
              <TruncatedWithTooltip text={joined} />
            ) : (
              <span className="text-muted-foreground">—</span>
            );
          },
        },
        {
          id: "count",
          header: "Skills",
          sortable: false,
          hideOnMobile: true,
          headClassName: "w-[10%]",
          className: "w-[10%] whitespace-nowrap",
          cell: (row) => `${row.skills.length}`,
        },
        {
          id: "updatedAt",
          header: "Updated",
          headClassName: "w-[14%]",
          className: "w-[14%] whitespace-nowrap",
          cell: (row) => formatLocaleDate(row.updatedAt),
        },
      ]}
      mobileTitle={(row) => row.name || "Untitled group"}
      mobileSubtitle={(row) => `${row.skills.length} skill${row.skills.length === 1 ? "" : "s"}`}
      dataTest="skill-groups-table"
      actions={(row) => (
        <RowActionButtons onEdit={() => onEdit(row)} onDelete={() => onDelete(row.id)} />
      )}
    />
  ) : (
    <LibraryEntityCardGrid dataTest="skill-groups-table">
      {items.map((row) => (
        <LibraryEntityCard
          key={row.id}
          id={row.id}
          icon={Wrench}
          title={row.name}
          subtitle={
            row.skills.length > 0 ? row.skills.map((skill) => skill.name).join(", ") : undefined
          }
          body={`${row.skills.length} skill${row.skills.length === 1 ? "" : "s"}`}
          sortOrder={row.sortOrder}
          updatedAt={row.updatedAt}
          onEdit={() => onEdit(row)}
          onDelete={() => onDelete(row.id)}
        />
      ))}
    </LibraryEntityCardGrid>
  );
}
