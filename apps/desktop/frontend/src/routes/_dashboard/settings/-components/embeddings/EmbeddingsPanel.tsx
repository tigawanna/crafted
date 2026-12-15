/* Settings → Embeddings: three tabs over one subject. Models (what runs),
   Index (what is stored, per collection) and Activity (what the indexer is
   doing and has done). The tab lives in the URL hash, so the status bar's
   "Show activity" and the settings search can open a tab directly. */
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { Activity } from "react";
import { ActivityTab } from "./activity/ActivityTab";
import { IndexTab } from "./index/IndexTab";
import { ModelsTab } from "./models/ModelsTab";

export const EMBEDDINGS_TABS = [
  { value: "embedding-models", label: "Models", Content: ModelsTab },
  { value: "embedding-index", label: "Index", Content: IndexTab },
  { value: "embedding-activity", label: "Activity", Content: ActivityTab },
] as const;

type EmbeddingsTab = (typeof EMBEDDINGS_TABS)[number]["value"];

function isEmbeddingsTab(value: string): value is EmbeddingsTab {
  return EMBEDDINGS_TABS.some((tab) => tab.value === value);
}

export function EmbeddingsPanel() {
  const hash = useLocation({ select: (location) => location.hash });
  const navigate = useNavigate();
  const active = isEmbeddingsTab(hash) ? hash : "embedding-models";

  return (
    <Tabs
      value={active}
      onValueChange={(value) => {
        if (isEmbeddingsTab(value)) void navigate({ to: "/settings", hash: value, replace: true });
      }}
      className="gap-5 pt-4"
      data-test="embeddings-tabs"
    >
      <TabsList variant="line" className="border-b border-base-content/10 pb-1">
        {EMBEDDINGS_TABS.map((tab) => (
          <TabsTrigger key={tab.value} value={tab.value} data-test={`embeddings-tab-${tab.value}`}>
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {/* Each tab mounts once and is kept: <Activity> hides the others and
          pauses their effects, so switching back keeps scroll and state. */}
      {EMBEDDINGS_TABS.map(({ value, Content }) => (
        <Activity key={value} mode={active === value ? "visible" : "hidden"}>
          <TabsContent value={value} forceMount>
            <Content />
          </TabsContent>
        </Activity>
      ))}
    </Tabs>
  );
}
