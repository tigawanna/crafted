import { AiProviderModal } from "@/components/ai/settings/AiProviderModal";
import { AiSettingsPanel } from "@/components/ai/settings/AiSettingsPanel";
import type { AiSettings } from "@repo/ai-chat/settings/ai-settings";

interface ResumeAiProviderSettingsProps {
  clearSettings: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  saveSettings: (settings: AiSettings) => void;
  settings: AiSettings | null;
}

export function ResumeAiProviderSettings({
  clearSettings,
  open,
  onOpenChange,
  saveSettings,
  settings,
}: ResumeAiProviderSettingsProps) {
  return (
    <>
      <AiSettingsPanel settings={settings} onOpenSettings={() => onOpenChange(true)} />
      <AiProviderModal
        open={open}
        onOpenChange={onOpenChange}
        settings={settings}
        onSave={saveSettings}
        onClear={clearSettings}
      />
    </>
  );
}
