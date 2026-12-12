import { LocalBackupControls } from "@/components/backup/LocalBackupControls";
import { EventSourcedDbProvider } from "@/data-access-layer/event-sourced/provider";
import { HardDrive } from "lucide-react";
import { SettingsSection } from "./SettingsSection";

export function LocalBackupSection() {
  return (
    <SettingsSection
      icon={HardDrive}
      title="Local backup"
      description="Back up this browser’s library, restore a backup, or start over."
    >
      <EventSourcedDbProvider
        fallback={<p className="text-muted-foreground text-sm">Opening the local database…</p>}
      >
        <LocalBackupControls scope="this browser" />
      </EventSourcedDbProvider>
    </SettingsSection>
  );
}
