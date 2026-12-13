/* Table view of assistant skills; the name opens the editor drawer. */
import { skillExcerpt } from "@repo/app-db/rows/assistant-skills/assistant-skill-markdown";
import type { AssistantSkill } from "@repo/app-db/schemas";
import { formatLocaleDate } from "@repo/utils/date-helpers";
import { ResponsiveEntityTable } from "../../library/ResponsiveEntityTable";
import { TruncatedWithTooltip } from "../../library/TruncatedWithTooltip";
import { SkillMarkers, SkillScopes } from "./SkillBadges";
import { SKILL_DEFAULT_SORT } from "./use-skill-page";

export function SkillTable({
  skills,
  onOpen,
}: {
  skills: AssistantSkill[];
  onOpen: (id: string) => void;
}) {
  return (
    <ResponsiveEntityTable
      rows={skills}
      tableClassName="table-fixed"
      defaultSortBy={SKILL_DEFAULT_SORT.sortBy}
      defaultSortDirection={SKILL_DEFAULT_SORT.direction}
      columns={[
        {
          id: "name",
          header: "Name",
          headClassName: "w-[28%]",
          className: "max-w-0 w-[28%]",
          cell: (skill) => (
            <button
              type="button"
              className="flex w-full min-w-0 items-center gap-2 text-left"
              onClick={() => onOpen(skill.id)}
              data-test={`assistant-skill-open-${skill.id}`}
            >
              <span className="truncate font-medium hover:underline">{skill.name}</span>
              <SkillMarkers skill={skill} />
            </button>
          ),
        },
        {
          id: "body",
          header: "What it does",
          sortable: false,
          hideOnMobile: true,
          className: "max-w-0",
          cell: (skill) => <TruncatedWithTooltip text={skillExcerpt(skill) || "—"} />,
        },
        {
          id: "scopes",
          header: "Loads in",
          sortable: false,
          headClassName: "w-[20%]",
          className: "w-[20%]",
          cell: (skill) => <SkillScopes skill={skill} />,
        },
        {
          id: "updatedAt",
          header: "Updated",
          headClassName: "w-[12%]",
          className: "w-[12%] whitespace-nowrap",
          cell: (skill) => formatLocaleDate(skill.updatedAt),
        },
      ]}
      mobileTitle={(skill) => skill.name}
      mobileSubtitle={(skill) => skillExcerpt(skill)}
      dataTest="assistant-skills-table"
    />
  );
}
