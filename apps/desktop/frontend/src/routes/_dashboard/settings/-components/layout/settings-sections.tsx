/* The settings map: categories in the left rail, and the sections each one shows.
   Titles and keywords here only drive the rail and the search box; each section renders its own copy. */
import { Brain, Database, Palette, RefreshCw, Sparkles, type LucideIcon } from "lucide-react";
import type { ComponentType } from "react";
import { AiCard } from "../AiCard";
import { ColorsCard } from "../ColorsCard";
import { EmbeddingIndexCard } from "../embeddings/EmbeddingIndexCard";
import { EmbeddingModelsCard } from "../embeddings/EmbeddingModelsCard";
import { LocalBackupCard } from "../LocalBackupCard";
import { ScaleCard } from "../ScaleCard";
import { SyncCard } from "../SyncCard";
import { SyncServerCard } from "../SyncServerCard";
import { ThemeModeCard } from "../ThemeModeCard";

export type SettingsCategoryId = "appearance" | "ai" | "embeddings" | "sync" | "backup";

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
};

export const SETTINGS_CATEGORIES: SettingsCategory[] = [
  {
    id: "appearance",
    label: "Appearance",
    description: "Theme, size and colors",
    icon: Palette,
  },
  { id: "ai", label: "AI", description: "Assistant key, model and prompt", icon: Sparkles },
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
    id: "embedding-models",
    category: "embeddings",
    title: "Embedding models",
    keywords: "embeddinggemma litert local semantic search download model",
    Component: EmbeddingModelsCard,
  },
  {
    id: "embedding-index",
    category: "embeddings",
    title: "Embedding index",
    keywords: "re-index vectors semantic search",
    Component: EmbeddingIndexCard,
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
];

/** Category for a URL hash: a category id, or the id of a section inside one. */
export function categoryForHash({ hash }: { hash: string }): SettingsCategoryId {
  const category = SETTINGS_CATEGORIES.find((c) => c.id === hash);
  if (category) return category.id;
  return SETTINGS_SECTIONS.find((s) => s.id === hash)?.category ?? "appearance";
}

/** Sections whose title or keywords contain every word of `query`. */
export function matchSections({ query }: { query: string }) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return SETTINGS_SECTIONS.filter((section) => {
    const haystack = `${section.title} ${section.keywords}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}
