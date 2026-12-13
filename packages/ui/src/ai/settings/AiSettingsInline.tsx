/* AI settings mounted in a settings page. The same form opens in a side sheet from the
   assistants (EventSourcedAiSettingsSheet); a settings page has room, so it sits inline there. */
import { AiSettingsForm } from "../chat/AiSettingsForm";

export function AiSettingsInline() {
  return <AiSettingsForm footerClassName="border-border/60 border-t pt-4" />;
}
