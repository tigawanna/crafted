/* The settings map: categories in the left rail, and the sections each one shows.
   Titles and keywords here only drive the rail and the search box; each section renders its own copy. */
import { CatIcon } from "@/components/icon/cat/CatIcon";
import {
  Activity,
  Bot,
  Brain,
  Database,
  Info,
  Palette,
  RefreshCw,
  type LucideIcon,
} from "lucide-react";
import type { ComponentType } from "react";
import { AgentsCard } from "../AgentsCard";
import { AiCard } from "../AiCard";
import { ColorsCard } from "../ColorsCard";
import { AboutAppCard } from "../about/AboutAppCard";
import { VersionCard } from "../about/VersionCard";
import { EmbeddingsSettingsCard } from "../EmbeddingsSettingsCard";
import { LocalBackupCard } from "../LocalBackupCard";
import { AgentHealthCard } from "../performance/AgentHealthCard";
import { HistoryCard } from "../performance/HistoryCard";
import { LiveCard } from "../performance/LiveCard";
import { MachineCard } from "../performance/MachineCard";
import { PerformanceDataCard } from "../performance/PerformanceDataCard";
import { SpikesCard } from "../performance/SpikesCard";
import { ScaleCard } from "../ScaleCard";
import { SyncCard } from "../SyncCard";
import { SyncServerCard } from "../sync-server/SyncServerCard";
import { ThemeModeCard } from "../ThemeModeCard";

export type SettingsCategoryId =
  | "appearance"
  | "ai"
  | "agents"
  | "embeddings"
  | "sync"
  | "backup"
  | "performance"
  | "about";

export type SettingsCategory = {
  id: SettingsCategoryId;
  label: string;
  description: string;
  icon: LucideIcon;
};

export type SettingsSection = {
  /** Anchor id; also accepted as the URL hash (`/settings#sync`). */
  id: string;
  category: SettingsCategoryId;
  title: string;
  keywords: string;
  Component: ComponentType;
  /** Other hashes that open this section, such as the tabs inside it. */
  aliases?: readonly string[];
};

export const SETTINGS_CATEGORIES: SettingsCategory[] = [
  {
    id: "appearance",
    label: "Appearance",
    description: "Theme, size and colors",
    icon: Palette,
  },
  { id: "ai", label: "AI", description: "Assistant key, model and prompt", icon: CatIcon },
  {
    id: "agents",
    label: "Agents",
    description: "Claude Code and other agents working in your library",
    icon: Bot,
  },
  {
    id: "embeddings",
    label: "Embeddings",
    description: "Search by meaning, on this device",
    icon: Brain,
  },
  {
    id: "sync",
    label: "Sync",
    description: "Account sync and the server it talks to",
    icon: RefreshCw,
  },
  { id: "backup", label: "Backup", description: "Back up, restore or start over", icon: Database },
  {
    id: "performance",
    label: "Performance",
    description: "CPU, memory and assistant tool health on this device",
    icon: Activity,
  },
  {
    id: "about",
    label: "About",
    description: "What CraVfted is, the version you run, and earlier releases",
    icon: Info,
  },
];

export const SETTINGS_SECTIONS: SettingsSection[] = [
  {
    id: "theme",
    category: "appearance",
    title: "Theme",
    keywords: "dark light system mode",
    Component: ThemeModeCard,
  },
  {
    id: "size",
    category: "appearance",
    title: "Size",
    keywords: "scale zoom font text readability",
    Component: ScaleCard,
  },
  {
    id: "settings-custom-themes",
    category: "appearance",
    title: "Colors",
    keywords: "accent primary background palette saved themes",
    Component: ColorsCard,
  },
  {
    id: "ai",
    category: "ai",
    title: "AI assistants",
    keywords: "openrouter key model prompt",
    Component: AiCard,
  },
  {
    id: "agents",
    category: "agents",
    title: "Outside agents",
    keywords: "mcp claude code codex cursor connect server port follow live",
    Component: AgentsCard,
  },
  {
    id: "embeddings",
    category: "embeddings",
    title: "Embeddings",
    keywords:
      "embeddinggemma litert local semantic search model on off pause disable cool down cores turbo threads cpu throttle",
    Component: EmbeddingsSettingsCard,
  },
  {
    id: "sync",
    category: "sync",
    title: "Sync",
    keywords: "account web devices",
    Component: SyncCard,
  },
  {
    id: "sync-server",
    category: "sync",
    title: "Sync server",
    keywords: "self-hosted url contract",
    Component: SyncServerCard,
  },
  {
    id: "local-backup",
    category: "backup",
    title: "Local backup",
    keywords: "export import restore reset data",
    Component: LocalBackupCard,
  },
  {
    id: "performance",
    category: "performance",
    title: "Live",
    keywords: "cpu memory ram usage telemetry fans live",
    Component: LiveCard,
  },
  {
    id: "performance-machine",
    category: "performance",
    title: "This computer",
    keywords: "cpu memory ram gpu graphics machine system load",
    Component: MachineCard,
  },
  {
    id: "performance-history",
    category: "performance",
    title: "History",
    keywords: "cpu memory median p95 histogram minutes",
    Component: HistoryCard,
  },
  {
    id: "performance-spikes",
    category: "performance",
    title: "Spikes",
    keywords: "cpu memory spike jump slow",
    Component: SpikesCard,
  },
  {
    id: "performance-agent",
    category: "performance",
    title: "Assistant tools",
    keywords: "agent tool calls errors failures traces timeout",
    Component: AgentHealthCard,
  },
  {
    id: "performance-data",
    category: "performance",
    title: "Performance data",
    keywords: "telemetry history retention save clear privacy traces",
    Component: PerformanceDataCard,
  },
  {
    id: "about-app",
    category: "about",
    title: "What CraVfted is",
    keywords: "about what is cravfted purpose why resume career harness",
    Component: AboutAppCard,
  },
  {
    id: "about",
    category: "about",
    title: "Version",
    keywords: "version update upgrade release downgrade previous older rollback download",
    Component: VersionCard,
  },
];

/** Category for a URL hash: a category id, or the id of a section inside one. */
export function categoryForHash({ hash }: { hash: string }): SettingsCategoryId {
  const category = SETTINGS_CATEGORIES.find((c) => c.id === hash);
  if (category) return category.id;
  const section = SETTINGS_SECTIONS.find((s) => s.id === hash || s.aliases?.includes(hash));
  return section?.category ?? "appearance";
}

/** Sections whose title or keywords contain every word of `query`. */
export function matchSections({ query }: { query: string }) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return SETTINGS_SECTIONS.filter((section) => {
    const haystack = `${section.title} ${section.keywords}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}
