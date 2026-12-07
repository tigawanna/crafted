/* Cards, stacks and section wrappers shared by the spec templates. */
import type { ResumeDocumentV1, SectionKey } from "@repo/isomorphic/resume/schema";
import { SpecCtx, el, nid } from "./primitives";
import {
  buildEducationChildren,
  buildExperienceChildren,
  buildHeaderChildren,
  buildNotesChildren,
  buildProjectsChildren,
  buildSkillsBadges,
  buildSkillsFlat,
  buildSkillsGrouped,
  buildSummaryChildren,
  buildTalksChildren,
} from "./section-builders";

export function wrapInCard(ctx: SpecCtx, title: string, children: string[]): string {
  const cardId = nid(ctx);
  ctx.elements[cardId] = el(
    cardId,
    "Card",
    { title, description: null, maxWidth: "full", centered: false },
    children,
  );
  return cardId;
}

export function wrapInStack(
  ctx: SpecCtx,
  dir: "vertical" | "horizontal",
  gap: string,
  children: string[],
): string {
  const id = nid(ctx);
  ctx.elements[id] = el(id, "Stack", { direction: dir, gap }, children);
  return id;
}

export function buildSection(
  ctx: SpecCtx,
  doc: ResumeDocumentV1,
  key: SectionKey,
  skillsStyle: "flat" | "grouped" | "badges",
  centered: boolean,
): string[] {
  switch (key) {
    case "header":
      return buildHeaderChildren(ctx, doc, centered);
    case "summary":
      return buildSummaryChildren(ctx, doc);
    case "experience":
      return buildExperienceChildren(ctx, doc);
    case "education":
      return buildEducationChildren(ctx, doc);
    case "projects":
      return buildProjectsChildren(ctx, doc);
    case "talks":
      return buildTalksChildren(ctx, doc);
    case "skills":
      if (skillsStyle === "flat") return buildSkillsFlat(ctx, doc);
      if (skillsStyle === "badges") return buildSkillsBadges(ctx, doc);
      return buildSkillsGrouped(ctx, doc);
    case "notes":
      return buildNotesChildren(ctx, doc);
    default:
      return [];
  }
}

export function sectionTitle(key: SectionKey, doc: ResumeDocumentV1): string {
  if (key === "header") return "Profile";
  if (key === "notes") return doc.notes.label.trim() || "Notes";
  return key.charAt(0).toUpperCase() + key.slice(1);
}
