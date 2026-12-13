/* "Shipped" / "Default" markers and scope chips, shared by the card and table views. */
import type { AssistantSkill, AssistantSkillScope } from "@repo/app-db/schemas";

export const SCOPE_LABEL: Record<AssistantSkillScope, string> = {
  resume: "Résumé",
  experience: "Experience",
  dashboard: "Dashboard",
};

export function SkillMarkers({ skill }: { skill: AssistantSkill }) {
  return (
    <>
      {skill.builtinKey ? (
        <span className="rounded-full bg-base-200 px-2 py-0.5 text-[10px] tracking-wide text-muted-foreground uppercase">
          Shipped
        </span>
      ) : null}
      {skill.isDefault ? (
        <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] text-primary">
          Default
        </span>
      ) : null}
    </>
  );
}

export function SkillScopes({ skill }: { skill: AssistantSkill }) {
  return (
    <span className="flex flex-wrap gap-1">
      {skill.scopes.map((scope) => (
        <span
          key={scope}
          className="rounded-full border border-base-content/10 px-2 py-0.5 text-[10px]"
        >
          {SCOPE_LABEL[scope]}
        </span>
      ))}
    </span>
  );
}
