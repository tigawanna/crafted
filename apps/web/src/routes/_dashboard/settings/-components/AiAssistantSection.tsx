import { AiSettingsLauncher } from "@/components/ai/settings/AiSettingsLauncher";
import { Sparkles } from "lucide-react";
import { SettingsSection } from "./SettingsSection";

export function AiAssistantSection() {
  return (
    <SettingsSection
      id="ai"
      icon={Sparkles}
      title="AI assistants"
      description="One setup for the dashboard assistant and the résumé editor."
      testId="settings-ai-section"
    >
      <AiSettingsLauncher />
    </SettingsSection>
  );
}
