import { AiSettingsInline } from "@/components/ai/settings/AiSettingsInline";
import { Sparkles } from "lucide-react";
import { SettingsSection } from "./SettingsSection";

export function AiAssistantSection() {
  return (
    <SettingsSection
      id="ai"
      icon={Sparkles}
      title="AI assistants"
      description="Key, model, provider routing and system prompt: one setup for the dashboard assistant and the résumé editor."
      testId="settings-ai-section"
    >
      <AiSettingsInline />
    </SettingsSection>
  );
}
