/* Works out a tab's label and icon from its location. Detail pages name the
   record they show; TabTitle looks that name up in the local database. */
import { CatIcon } from "@/components/icon/cat/CatIcon";
import type { SidebarItem } from "@/components/sidebar/types";
import { getHelpGuide } from "@/modules/help";
import { BookOpen, File, History, type LucideIcon, MessageSquareText } from "lucide-react";
import { desktopAccountRoutes, desktopPrimaryRoutes } from "../../sidebar/desktop-sidebar-routes";

export type TabEntity =
  | { kind: "resume"; id: string }
  | { kind: "job"; id: string }
  | { kind: "coverLetter"; id: string }
  | { kind: "experience"; id: string }
  | { kind: "assistantSkill"; id: string };

export type TabDescription = {
  /** Section name, used as the label until (or unless) the record's name loads. */
  title: string;
  icon: LucideIcon;
  entity?: TabEntity;
  /** Extra word after the record name, e.g. "History". */
  suffix?: string;
};

function flatten({ items }: { items: SidebarItem[] }): SidebarItem[] {
  return items.flatMap((item) => [item, ...flatten({ items: item.sublinks ?? [] })]);
}

const sections = new Map<string, { title: string; icon: LucideIcon }>();
for (const item of flatten({ items: [...desktopPrimaryRoutes, ...desktopAccountRoutes] })) {
  // "Resume Data" shares /experiences with its first sublink; keep the sublink's name.
  if (item.icon && !item.sublinks?.length)
    sections.set(item.href, { title: item.title, icon: item.icon });
}

// Help pages are not in the sidebar, so name them here.
sections.set("/help", { title: "Help", icon: BookOpen });
sections.set("/whats-new", { title: "What's new", icon: CatIcon });
sections.set("/feedback", { title: "Feedback", icon: MessageSquareText });

const DETAIL_KINDS: Record<string, { kind: TabEntity["kind"]; title: string }> = {
  resumes: { kind: "resume", title: "Resume" },
  jobs: { kind: "job", title: "Job" },
  "cover-letters": { kind: "coverLetter", title: "Cover letter" },
  experiences: { kind: "experience", title: "Experience" },
  "assistant-skills": { kind: "assistantSkill", title: "Skill" },
};

export function describeTab({ path }: { path: string }): TabDescription {
  const pathname = path.split(/[?#]/)[0] || "/";
  const parts = pathname.split("/").filter(Boolean);
  const section = sections.get(`/${parts[0] ?? ""}`) ?? sections.get("/");
  const fallback = { title: section?.title ?? parts.at(-1) ?? "Page", icon: section?.icon ?? File };
  if (parts.length < 2) return fallback;
  if (parts[0] === "help") {
    const guide = getHelpGuide({ slug: decodeURIComponent(parts[1] ?? "") });
    return { title: guide?.name ?? "Help", icon: BookOpen };
  }

  const detail = DETAIL_KINDS[parts[0] ?? ""];
  const id = parts[1];
  if (!detail || !id) return fallback;
  const entity = { kind: detail.kind, id: decodeURIComponent(id) } satisfies TabEntity;
  if (parts[2] === "events") {
    return { title: detail.title, icon: History, entity, suffix: "History" };
  }
  return { title: detail.title, icon: section?.icon ?? File, entity };
}
