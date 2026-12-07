/* Résumé document to json-render spec, per template. */
import type { Spec } from "@json-render/core";
import type { ResumeDocumentV1, SectionKey, TemplateId } from "@repo/isomorphic/resume/schema";
import { buildSection, sectionTitle, wrapInCard, wrapInStack } from "./layout";
import { SpecCtx, el, nid, pushSeparator } from "./primitives";
import { buildNotesChildren } from "./section-builders";

export function buildClassicSpec(doc: ResumeDocumentV1): Spec {
  const ctx: SpecCtx = { elements: {}, counter: 0 };
  const rootChildren: string[] = [];

  for (const key of doc.sectionOrder) {
    const children = buildSection(ctx, doc, key, "flat", true);
    if (children.length === 0) continue;
    if (key !== "header") pushSeparator(ctx, rootChildren);
    const cardId = wrapInCard(ctx, sectionTitle(key, doc), children);
    rootChildren.push(cardId);
  }

  const rootId = wrapInStack(ctx, "vertical", "md", rootChildren);
  return { root: rootId, elements: ctx.elements };
}

export function buildSidebarSpec(doc: ResumeDocumentV1): Spec {
  const ctx: SpecCtx = { elements: {}, counter: 0 };

  const mainSections: SectionKey[] = ["header", "summary", "experience", "talks"];
  const sidebarSections: SectionKey[] = ["skills", "education", "projects"];

  const mainChildren: string[] = [];
  for (const key of doc.sectionOrder.filter((k) => mainSections.includes(k))) {
    const children = buildSection(ctx, doc, key, "grouped", false);
    if (children.length === 0) continue;
    mainChildren.push(wrapInCard(ctx, sectionTitle(key, doc), children));
  }

  const sideChildren: string[] = [];
  for (const key of doc.sectionOrder.filter((k) => sidebarSections.includes(k))) {
    const children = buildSection(ctx, doc, key, "grouped", false);
    if (children.length === 0) continue;
    sideChildren.push(wrapInCard(ctx, sectionTitle(key, doc), children));
  }

  const mainCol = wrapInStack(ctx, "vertical", "md", mainChildren);
  const sideCol = wrapInStack(ctx, "vertical", "md", sideChildren);

  const gridId = nid(ctx);
  ctx.elements[gridId] = el(gridId, "Grid", { columns: 2, gap: "lg" }, [mainCol, sideCol]);

  const notesChildren = buildNotesChildren(ctx, doc);
  if (notesChildren.length === 0) {
    return { root: gridId, elements: ctx.elements };
  }
  const notesCard = wrapInCard(ctx, sectionTitle("notes", doc), notesChildren);
  const rootId = wrapInStack(ctx, "vertical", "md", [gridId, notesCard]);
  return { root: rootId, elements: ctx.elements };
}

export function buildAccentSpec(doc: ResumeDocumentV1): Spec {
  const ctx: SpecCtx = { elements: {}, counter: 0 };
  const rootChildren: string[] = [];

  for (const key of doc.sectionOrder) {
    const children = buildSection(ctx, doc, key, "flat", false);
    if (children.length === 0) continue;
    pushSeparator(ctx, rootChildren);
    const cardId = wrapInCard(ctx, sectionTitle(key, doc), children);
    rootChildren.push(cardId);
  }

  const rootId = wrapInStack(ctx, "vertical", "md", rootChildren);
  return { root: rootId, elements: ctx.elements };
}

export function buildModernSpec(doc: ResumeDocumentV1): Spec {
  const ctx: SpecCtx = { elements: {}, counter: 0 };

  const leftSections: SectionKey[] = ["header", "experience", "education", "talks"];
  const rightSections: SectionKey[] = ["summary", "skills", "projects"];

  const leftChildren: string[] = [];
  for (const key of doc.sectionOrder.filter((k) => leftSections.includes(k))) {
    const children = buildSection(ctx, doc, key, "badges", false);
    if (children.length === 0) continue;
    leftChildren.push(wrapInCard(ctx, sectionTitle(key, doc), children));
  }

  const rightChildren: string[] = [];
  for (const key of doc.sectionOrder.filter((k) => rightSections.includes(k))) {
    const children = buildSection(ctx, doc, key, "badges", false);
    if (children.length === 0) continue;
    rightChildren.push(wrapInCard(ctx, sectionTitle(key, doc), children));
  }

  const leftCol = wrapInStack(ctx, "vertical", "md", leftChildren);
  const rightCol = wrapInStack(ctx, "vertical", "md", rightChildren);

  const gridId = nid(ctx);
  ctx.elements[gridId] = el(gridId, "Grid", { columns: 2, gap: "lg" }, [leftCol, rightCol]);

  const notesChildren = buildNotesChildren(ctx, doc);
  if (notesChildren.length === 0) {
    return { root: gridId, elements: ctx.elements };
  }
  const notesCard = wrapInCard(ctx, sectionTitle("notes", doc), notesChildren);
  const rootId = wrapInStack(ctx, "vertical", "md", [gridId, notesCard]);
  return { root: rootId, elements: ctx.elements };
}

export const specBuilders: Record<TemplateId, (doc: ResumeDocumentV1) => Spec> = {
  classic: buildClassicSpec,
  sidebar: buildSidebarSpec,
  accent: buildAccentSpec,
  modern: buildModernSpec,
};

export function resumeDocumentToSpec(doc: ResumeDocumentV1, templateId?: TemplateId): Spec {
  const tid = templateId ?? doc.meta.templateId;
  return specBuilders[tid](doc);
}
