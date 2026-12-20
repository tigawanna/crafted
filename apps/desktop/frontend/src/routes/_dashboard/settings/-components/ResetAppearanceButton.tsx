import { Button } from "@/components/ui/button";
import { isAtDefaults, resetAppearance, useAppearance } from "@/lib/appearance/store";
import { RotateCcw } from "lucide-react";

/** Shown at the top of Appearance and again beside the colours, where people fiddle most. */
export function ResetAppearanceButton({ dataTest }: { dataTest?: string }) {
  const appearance = useAppearance();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={isAtDefaults({ value: appearance })}
      onClick={resetAppearance}
      data-test={dataTest}
    >
      <RotateCcw className="size-3.5" aria-hidden />
      Reset to system defaults
    </Button>
  );
}
