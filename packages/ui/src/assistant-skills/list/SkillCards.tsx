/* Cards view: name, markers, excerpt and scopes; a click opens the editor drawer. */
import { skillExcerpt } from "@repo/app-db/rows/assistant-skills/assistant-skill-markdown";
import type { AssistantSkill } from "@repo/app-db/schemas";
import { SkillMarkers, SkillScopes } from "./SkillBadges";

export function SkillCards({
  skills,
  onOpen,
}: {
  skills: AssistantSkill[];
  onOpen: (id: string) => void;
}) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-test="assistant-skill-list">
      {skills.map((skill) => (
        <li key={skill.id}>
          <button
            type="button"
            onClick={() => onOpen(skill.id)}
            className="flex h-full w-full flex-col gap-2 rounded-xl border border-base-content/10 px-3 py-3 text-left transition-colors hover:bg-base-200/60"
            data-test={`assistant-skill-row-${skill.id}`}
          >
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{skill.name}</span>
              <SkillMarkers skill={skill} />
            </span>
            <span className="line-clamp-2 text-xs leading-5 text-muted-foreground">
              {skillExcerpt(skill)}
            </span>
            <SkillScopes skill={skill} />
          </button>
        </li>
      ))}
    </ul>
  );
}
