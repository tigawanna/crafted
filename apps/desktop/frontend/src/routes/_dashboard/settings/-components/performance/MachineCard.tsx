/* The whole computer, not just this app: CPU, memory and GPU. Embedding
   reads the same numbers to cool down on its own when the machine is busy. */
import { MachineWidgets } from "@/modules/embeddings/controls/MachineWidgets";
import { SettingsCard } from "../SettingsCard";

export function MachineCard() {
  return (
    <SettingsCard
      id="performance-machine"
      title="This computer"
      description="Every program together, read every 2 seconds. GPU usage shows when the driver reports it (AMD and NVIDIA do; most Intel graphics don't)."
    >
      <MachineWidgets />
    </SettingsCard>
  );
}
