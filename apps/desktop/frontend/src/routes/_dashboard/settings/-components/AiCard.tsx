import { AiSettingsInline } from "@/components/ai/settings/AiSettingsInline";
import { SettingsCard } from "./SettingsCard";

/** Same AI setup as web, mounted inline: the Settings pane has room, so no drawer over it.
    The key, model and prompt live in this device's local settings row. */
export function AiCard() {
  return (
    <SettingsCard
      id="ai"
      title="AI assistants"
      description="Key, model, provider routing and system prompt: one setup for the dashboard assistant and the résumé editor."
    >
      <AiSettingsInline />
    </SettingsCard>
  );
}
