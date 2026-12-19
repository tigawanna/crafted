/* Embeddings: what runs (Models), what it is doing (Activity) and what it
   has written (Stored vectors), on a page
   of its own beside Sync events and Settings. The switches that only change
   behaviour live in Settings → Embeddings; this page is for watching the work
   and acting on it. The tab is in the URL (?tab=), so the status bar and the
   command palette can open either one directly. */
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Link } from "@tanstack/react-router";
import { Settings } from "lucide-react";
import { Activity } from "react";
import { ActivityTab } from "./activity/ActivityTab";
import { ModelsTab } from "./models/ModelsTab";
import { StoredVectorsTab } from "./vectors/StoredVectorsTab";

export const EMBEDDINGS_TABS = [
  { value: "models", label: "Models", Content: ModelsTab },
  { value: "activity", label: "Activity", Content: ActivityTab },
  { value: "vectors", label: "Stored vectors", Content: StoredVectorsTab },
] as const;

export type EmbeddingsTab = (typeof EMBEDDINGS_TABS)[number]["value"];

export function isEmbeddingsTab(value: unknown): value is EmbeddingsTab {
  return EMBEDDINGS_TABS.some((tab) => tab.value === value);
}

export function EmbeddingsPage({
  tab,
  onTabChange,
}: {
  tab: EmbeddingsTab;
  onTabChange: (next: { tab: EmbeddingsTab }) => void;
}) {
  return (
    <div className="h-full min-h-0 w-full overflow-y-auto" data-test="desktop-embeddings">
      <div className="flex w-full max-w-5xl flex-col gap-5 px-8 py-6">
        <header className="flex items-end justify-between gap-4 border-b border-base-content/10 pb-4">
          <div>
            <h1 className="text-2xl font-semibold">Embeddings</h1>
            <p className="text-sm text-muted-foreground">
              Search by meaning, on this device. The model, and what it is doing.
            </p>
          </div>
          <Link
            to="/settings"
            hash="embeddings"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-base-content"
            data-test="embeddings-open-settings"
          >
            <Settings className="size-3.5" aria-hidden />
            Embedding settings
          </Link>
        </header>
        <Tabs
          value={tab}
          onValueChange={(value) => {
            if (isEmbeddingsTab(value)) onTabChange({ tab: value });
          }}
          className="gap-5"
          data-test="embeddings-tabs"
        >
          <TabsList variant="line" className="border-b border-base-content/10 pb-1">
            {EMBEDDINGS_TABS.map((item) => (
              <TabsTrigger
                key={item.value}
                value={item.value}
                data-test={`embeddings-tab-${item.value}`}
              >
                {item.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {/* Each tab mounts once and is kept: <Activity> hides the other and
              pauses its effects (and its 2 s machine polling). */}
          {EMBEDDINGS_TABS.map(({ value, Content }) => (
            <Activity key={value} mode={tab === value ? "visible" : "hidden"}>
              <TabsContent value={value} forceMount>
                <Content />
              </TabsContent>
            </Activity>
          ))}
        </Tabs>
      </div>
    </div>
  );
}
