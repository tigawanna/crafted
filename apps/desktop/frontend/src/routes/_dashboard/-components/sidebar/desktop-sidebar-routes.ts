/* Sidebar links for the desktop shell: only routes desktop mounts (no credits, repos, admin). */
import { CatIcon } from "@/components/icon/cat/CatIcon";
import type { SidebarItem } from "@/components/sidebar/types";
import {
  Award,
  Brain,
  Briefcase,
  Contact,
  FileText,
  FolderKanban,
  Globe,
  GraduationCap,
  Heart,
  Inbox,
  LayoutDashboard,
  Link,
  Mail,
  MessageSquareText,
  Mic,
  Notebook,
  Settings,
  StickyNote,
  Wrench,
} from "lucide-react";

export const desktopPrimaryRoutes = [
  { title: "Dashboard", href: "/", icon: LayoutDashboard },
  { title: "Resumes", href: "/resumes", icon: FileText },
  { title: "Jobs", href: "/jobs", icon: Briefcase },
  { title: "Cover letters", href: "/cover-letters", icon: Mail },
  { title: "Application answers", href: "/application-answers", icon: MessageSquareText },
  { title: "Assistant skills", href: "/assistant-skills", icon: CatIcon },
  {
    title: "Resume Data",
    href: "/experiences",
    icon: Briefcase,
    sublinks: [
      { title: "Experiences", href: "/experiences", icon: Briefcase },
      { title: "Education", href: "/education", icon: GraduationCap },
      { title: "Projects", href: "/resume-projects", icon: FolderKanban },
      { title: "Skills", href: "/skill-groups", icon: Wrench },
      { title: "Certifications", href: "/certifications", icon: Award },
      { title: "Talks", href: "/talks", icon: Mic },
      { title: "Volunteers", href: "/volunteers", icon: Heart },
      { title: "Languages", href: "/languages", icon: Globe },
      { title: "Contacts", href: "/contacts", icon: Contact },
      { title: "Links", href: "/links", icon: Link },
      { title: "Summaries", href: "/summaries", icon: StickyNote },
      { title: "Notes", href: "/notes", icon: Notebook },
    ],
  },
] satisfies SidebarItem[];

export const desktopAccountRoutes = [
  { title: "Sync events", href: "/events", icon: Inbox },
  { title: "Embeddings", href: "/embeddings", icon: Brain },
  { title: "Settings", href: "/settings", icon: Settings },
] satisfies SidebarItem[];
