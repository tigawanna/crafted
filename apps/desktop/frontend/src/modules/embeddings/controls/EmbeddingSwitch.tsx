/* The one switch for all background embedding. Off: nothing is embedded and
   search uses words only; edits made meanwhile are caught up when it comes
   back on (internal/embeddings/indexer_settings.go). */
import { Switch } from "@/components/ui/switch";
import { useEmbeddingSettings } from "./use-embedding-settings";

export function EmbeddingSwitch() {
  const { settings, update } = useEmbeddingSettings();
  return (
    <div className="flex items-start justify-between gap-4 rounded-lg ring-1 ring-base-content/10 ring-inset p-3">
      <label htmlFor="embedding-enabled" className="flex flex-col gap-0.5 text-sm">
        <span>Search by meaning</span>
        <span className="text-xs text-muted-foreground">
          A small model on this computer turns your library into vectors so search finds related
          wording, not just the same words. Turn it off to stop all embedding at once: running work
          stops, search uses words only, and anything you edit meanwhile is caught up when you turn
          it back on.
        </span>
      </label>
      <Switch
        id="embedding-enabled"
        checked={settings.enabled}
        onCheckedChange={(enabled) => update({ enabled })}
        data-test="embedding-enabled"
      />
    </div>
  );
}
