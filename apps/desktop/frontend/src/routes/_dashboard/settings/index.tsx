import { Button } from "@/components/ui/button";
import { isAtDefaults, resetAppearance, useAppearance } from "@/lib/appearance/store";
import { createFileRoute } from "@tanstack/react-router";
import { RotateCcw } from "lucide-react";
import { AiCard } from "./-components/AiCard";
import { ColorsCard } from "./-components/ColorsCard";
import { LocalBackupCard } from "./-components/LocalBackupCard";
import { SyncCard } from "./-components/SyncCard";
import { SyncServerCard } from "./-components/SyncServerCard";
import { ScaleCard } from "./-components/ScaleCard";
import { ThemeModeCard } from "./-components/ThemeModeCard";

export const Route = createFileRoute("/_dashboard/settings/")({
  component: SettingsPage,
});

function SettingsPage() {
  const appearance = useAppearance();
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">Settings</h1>
          <p className="text-sm text-base-content/70">Appearance, AI and sync</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={isAtDefaults({ value: appearance })}
          onClick={resetAppearance}
          data-test="desktop-settings-reset"
        >
          <RotateCcw className="size-3.5" aria-hidden />
          Reset to system defaults
        </Button>
      </header>
      <div className="grid gap-4 lg:grid-cols-2">
        <ThemeModeCard />
        <ScaleCard />
      </div>
      <ColorsCard />
      <AiCard />
      <SyncCard />
      <SyncServerCard />
      <LocalBackupCard />
    </div>
  );
}
