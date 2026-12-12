import { AiSettingsLauncher } from "@/components/ai/settings/AiSettingsLauncher";
import { SettingsCard } from "./SettingsCard";

/** Same AI setup as web: the key, model and prompt live in this device's local settings row. */
export function AiCard() {
  return (
    <SettingsCard
      id="ai"
      eyebrow="AI"
      title="AI assistants"
      description="One setup for the dashboard assistant and the résumé editor. Your OpenRouter key stays on this device."
    >
      <AiSettingsLauncher />
    </SettingsCard>
  );
}
