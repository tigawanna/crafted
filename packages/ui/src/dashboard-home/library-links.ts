/* The library collections the dashboard links to, with the route path both hosts use. */
import type { AppCollectionName } from "@repo/app-db/collections/types";
import {
  Award,
  Briefcase,
  Contact,
  FileText,
  FolderKanban,
  Globe,
  GraduationCap,
  Heart,
  Link as LinkIcon,
  Mic,
  Notebook,
  StickyNote,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export type LibraryLink = {
  title: string;
  /** Route path; web and desktop mount library pages at the same paths. */
  href: string;
  icon: LucideIcon;
  collection: AppCollectionName;
};

export const libraryLinks: readonly LibraryLink[] = [
  { title: "Résumés", href: "/resumes", icon: FileText, collection: "resume" },
  { title: "Experiences", href: "/experiences", icon: Briefcase, collection: "resumeExperience" },
  { title: "Education", href: "/education", icon: GraduationCap, collection: "resumeEducation" },
  { title: "Projects", href: "/resume-projects", icon: FolderKanban, collection: "resumeProject" },
  { title: "Skills", href: "/skill-groups", icon: Wrench, collection: "resumeSkillGroup" },
  {
    title: "Certifications",
    href: "/certifications",
    icon: Award,
    collection: "resumeCertification",
  },
  { title: "Talks", href: "/talks", icon: Mic, collection: "resumeTalk" },
  { title: "Volunteers", href: "/volunteers", icon: Heart, collection: "resumeVolunteer" },
  { title: "Languages", href: "/languages", icon: Globe, collection: "resumeLanguage" },
  { title: "Contacts", href: "/contacts", icon: Contact, collection: "resumeContact" },
  { title: "Links", href: "/links", icon: LinkIcon, collection: "resumeLink" },
  { title: "Summaries", href: "/summaries", icon: StickyNote, collection: "resumeSummary" },
  { title: "Notes", href: "/notes", icon: Notebook, collection: "resumeNote" },
];
