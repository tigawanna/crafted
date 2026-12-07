/* Spec children for each résumé section. */
import type { ResumeDocumentV1 } from "@repo/isomorphic/resume/schema";
import { SpecCtx, el, headerContactParts, nid, pushHeading, pushText } from "./primitives";

export function buildHeaderChildren(
  ctx: SpecCtx,
  doc: ResumeDocumentV1,
  centered: boolean,
): string[] {
  const c: string[] = [];
  if (!doc.header.enabled) return c;
  pushHeading(ctx, c, doc.header.fullName, "h1");
  pushText(ctx, c, doc.header.headline);
  const contactParts = headerContactParts(doc);
  if (contactParts.length > 0) {
    pushText(ctx, c, contactParts.join(centered ? "  •  " : " · "));
  }
  if (doc.header.links.length > 0) {
    const linkIds: string[] = [];
    for (const l of doc.header.links) {
      const lid = nid(ctx);
      ctx.elements[lid] = el(lid, "Link", { href: l.url, label: l.label });
      linkIds.push(lid);
    }
    const rowId = nid(ctx);
    ctx.elements[rowId] = el(rowId, "Stack", { direction: "horizontal", gap: "sm" }, linkIds);
    c.push(rowId);
  }
  return c;
}

export function buildSummaryChildren(ctx: SpecCtx, doc: ResumeDocumentV1): string[] {
  const c: string[] = [];
  if (!doc.summary.enabled) return c;
  pushText(ctx, c, doc.summary.text);
  return c;
}

export function buildExperienceChildren(ctx: SpecCtx, doc: ResumeDocumentV1): string[] {
  const c: string[] = [];
  if (!doc.experience.enabled) return c;
  for (const ex of doc.experience.items) {
    pushHeading(ctx, c, `${ex.role} · ${ex.company}`, "h3");
    pushText(ctx, c, `${ex.start} – ${ex.end}`);
    for (const b of ex.bullets) {
      pushText(ctx, c, `• ${b}`);
    }
  }
  return c;
}

export function buildEducationChildren(ctx: SpecCtx, doc: ResumeDocumentV1): string[] {
  const c: string[] = [];
  if (!doc.education.enabled) return c;
  for (const ed of doc.education.items) {
    pushText(ctx, c, `${ed.degree} — ${ed.school} (${ed.year})`);
    if (ed.description?.trim()) pushText(ctx, c, ed.description.trim());
  }
  return c;
}

export function buildProjectsChildren(ctx: SpecCtx, doc: ResumeDocumentV1): string[] {
  const c: string[] = [];
  if (!doc.projects.enabled) return c;
  for (const p of doc.projects.items) {
    const pid = nid(ctx);
    ctx.elements[pid] = el(pid, "Link", { href: p.url, label: p.name });
    c.push(pid);
    pushText(ctx, c, p.description);
    if (p.tech.length > 0) {
      pushText(ctx, c, p.tech.join(" · "));
    }
  }
  return c;
}

export function buildTalksChildren(ctx: SpecCtx, doc: ResumeDocumentV1): string[] {
  const c: string[] = [];
  if (!doc.talks.enabled) return c;
  for (const t of doc.talks.items) {
    pushHeading(ctx, c, t.title, "h3");
    const meta = [t.event, t.date].filter((x) => x.trim()).join(" · ");
    if (meta) pushText(ctx, c, meta);
    if (t.links.length > 0) {
      const linkIds: string[] = [];
      for (const l of t.links) {
        if (l.url.trim()) {
          const lid = nid(ctx);
          ctx.elements[lid] = el(lid, "Link", { href: l.url, label: l.label });
          linkIds.push(lid);
        } else if (l.label.trim()) {
          const tid = nid(ctx);
          ctx.elements[tid] = el(tid, "Text", { text: l.label, variant: "body" });
          linkIds.push(tid);
        }
      }
      if (linkIds.length > 0) {
        const rowId = nid(ctx);
        ctx.elements[rowId] = el(rowId, "Stack", { direction: "horizontal", gap: "sm" }, linkIds);
        c.push(rowId);
      }
    }
  }
  return c;
}

export function buildSkillsFlat(ctx: SpecCtx, doc: ResumeDocumentV1): string[] {
  const c: string[] = [];
  if (!doc.skills.enabled) return c;
  const all = doc.skills.groups.flatMap((g) => g.items);
  if (all.length > 0) {
    pushText(ctx, c, all.join(" · "));
  }
  return c;
}

export function buildSkillsGrouped(ctx: SpecCtx, doc: ResumeDocumentV1): string[] {
  const c: string[] = [];
  if (!doc.skills.enabled) return c;
  for (const g of doc.skills.groups) {
    pushHeading(ctx, c, g.name, "h3");
    if (g.items.length > 0) {
      pushText(ctx, c, g.items.join(" · "));
    }
  }
  return c;
}

export function buildSkillsBadges(ctx: SpecCtx, doc: ResumeDocumentV1): string[] {
  const c: string[] = [];
  if (!doc.skills.enabled) return c;
  const badges: string[] = [];
  for (const g of doc.skills.groups) {
    for (const s of g.items) {
      const bid = nid(ctx);
      ctx.elements[bid] = el(bid, "Badge", { text: s, variant: "outline" });
      badges.push(bid);
    }
  }
  if (badges.length > 0) {
    const rowId = nid(ctx);
    ctx.elements[rowId] = el(rowId, "Stack", { direction: "horizontal", gap: "sm" }, badges);
    c.push(rowId);
  }
  return c;
}

export function buildNotesChildren(ctx: SpecCtx, doc: ResumeDocumentV1): string[] {
  const c: string[] = [];
  if (!doc.notes.enabled || !doc.notes.text.trim()) return c;
  pushText(ctx, c, doc.notes.text);
  return c;
}
