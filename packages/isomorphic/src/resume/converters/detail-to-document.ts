import {
  SECTION_KEYS,
  TEMPLATE_IDS,
  toResumeDocumentV1,
  type ResumeDocumentV1,
  type SectionKey,
  type TemplateId,
} from "../schema.ts";
import type { ResumeDetailDTO } from "../dto.ts";

/** Convert a fully-loaded normalized ResumeDetailDTO into the flat ResumeDocumentV1 used for rendering, PDF, and LLM prompts. */
export function resumeDetailToDocument(detail: ResumeDetailDTO): ResumeDocumentV1 {
  const sectionOrder = detail.sections
    .filter((s) => SECTION_KEYS.includes(s.key as SectionKey))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((s) => s.key as SectionKey);

  // Fill in any missing section keys
  for (const key of SECTION_KEYS) {
    if (!sectionOrder.includes(key)) {
      sectionOrder.push(key);
    }
  }

  const sectionEnabled = (key: string): boolean => {
    const s = detail.sections.find((sec) => sec.key === key);
    const enabled: unknown = s?.enabled;
    if (enabled === 0 || enabled === "0" || enabled === false) return false;
    if (enabled === 1 || enabled === "1" || enabled === true) return true;
    return true;
  };

  const emailContact = detail.contacts.find((c) => c.type === "email");
  const locationContact = detail.contacts.find((c) => c.type === "location");
  /** Header contacts beyond the dedicated email / location fields — phone, address, website… */
  const contacts = detail.contacts
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .filter((c) => c.type !== "email" && c.type !== "location" && c.value.trim())
    .map((c) => ({ type: c.type, value: c.value, label: c.label }));
  const templateId: TemplateId = TEMPLATE_IDS.includes(detail.templateId as TemplateId)
    ? (detail.templateId as TemplateId)
    : "classic";

  return toResumeDocumentV1({
    version: 1,
    meta: { templateId },
    sectionOrder,
    header: {
      enabled: sectionEnabled("header"),
      fullName: detail.fullName,
      headline: detail.headline,
      email: emailContact?.value ?? "",
      location: locationContact?.value ?? "",
      ...(contacts.length > 0 ? { contacts } : {}),
      links: detail.links
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((l) => ({ label: l.label, url: l.url })),
    },
    summary: {
      enabled: sectionEnabled("summary"),
      text: detail.summaries.sort((a, b) => a.sortOrder - b.sortOrder)[0]?.text ?? "",
    },
    notes: {
      enabled: sectionEnabled("notes"),
      label: detail.notes.sort((a, b) => a.sortOrder - b.sortOrder)[0]?.label || "Notes",
      text: detail.notes.sort((a, b) => a.sortOrder - b.sortOrder)[0]?.text ?? "",
    },
    experience: {
      enabled: sectionEnabled("experience"),
      items: detail.experiences
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((ex) => ({
          company: ex.company,
          role: ex.role,
          start: ex.startDate,
          end: ex.endDate,
          location: ex.location || undefined,
          bullets: ex.bullets.sort((a, b) => a.sortOrder - b.sortOrder).map((b) => b.text),
        })),
    },
    education: {
      enabled: sectionEnabled("education"),
      items: detail.education
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((ed) => ({
          school: ed.school,
          degree: ed.degree,
          field: ed.field || undefined,
          year: ed.endDate || ed.startDate,
          description: ed.description || undefined,
          bullets:
            ed.bullets.length > 0
              ? ed.bullets.sort((a, b) => a.sortOrder - b.sortOrder).map((b) => b.text)
              : undefined,
        })),
    },
    projects: {
      enabled: sectionEnabled("projects"),
      items: detail.projects
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((p) => ({
          name: p.name,
          url: p.url,
          homepageUrl: p.homepageUrl || undefined,
          description: p.description,
          tech: safeParseTech(p.tech),
        })),
    },
    talks: {
      enabled: sectionEnabled("talks"),
      items: detail.talks
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((t) => ({
          title: t.title,
          event: t.event,
          date: t.date,
          links: safeParseLinks(t.links),
        })),
    },
    skills: {
      enabled: sectionEnabled("skills"),
      groups: detail.skillGroups
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((g) => ({
          name: g.name,
          items: g.skills.sort((a, b) => a.sortOrder - b.sortOrder).map((s) => s.name),
        })),
    },
  });
}

function safeParseTech(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function safeParseLinks(raw: string): { label: string; url: string }[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is { label: string; url: string } =>
        typeof x === "object" &&
        x !== null &&
        typeof (x as Record<string, unknown>).label === "string" &&
        typeof (x as Record<string, unknown>).url === "string",
    );
  } catch {
    return [];
  }
}
