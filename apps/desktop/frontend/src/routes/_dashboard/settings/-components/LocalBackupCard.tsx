/* Local data: download the desktop library as JSON, or restore a backup (web's format). */
import { LocalBackupControls } from "@/components/backup/LocalBackupControls";
import { SettingsCard } from "./SettingsCard";

export function LocalBackupCard() {
  return (
    <SettingsCard
      eyebrow="Data"
      title="Local backup"
      description="Back up this device's library, restore a backup made here or on the web, or start over."
      id="local-backup"
    >
      <LocalBackupControls scope="this device" />
    </SettingsCard>
  );
}
