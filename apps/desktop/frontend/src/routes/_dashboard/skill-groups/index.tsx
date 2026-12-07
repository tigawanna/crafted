import { SkillGroupList } from "@/components/library/skill-groups/SkillGroupList";
import { resumeFilteredListSearchSchema } from "@repo/app-db/query/list-search";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_dashboard/skill-groups/")({
  component: SkillGroupList,
  validateSearch: (search) => resumeFilteredListSearchSchema.parse(search),
});
