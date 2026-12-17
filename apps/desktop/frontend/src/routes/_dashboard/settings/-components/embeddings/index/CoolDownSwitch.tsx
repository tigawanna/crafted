/* The cool-down switch: background indexing rests between embeds (longer as
   the CPU heats up) so a local model doesn't hold the processor at full load.
   On by default; turning it off indexes faster and runs the machine hotter.
   Go reads it before every rest (internal/embeddings/cooldown.go), so a
   change applies mid-pass. */
import { Switch } from "@/components/ui/switch";
import { embeddingsClient } from "@/modules/embeddings/embeddings-client";
import {
  EMBEDDING_COOL_DOWN_KEY,
  embeddingCoolDownQueryOptions,
} from "@/modules/embeddings/queries";
import { useMutation, useQuery } from "@tanstack/react-query";

export function CoolDownSwitch() {
  const { data: on = true } = useQuery(embeddingCoolDownQueryOptions);
  const save = useMutation({
    mutationFn: (next: boolean) => embeddingsClient.setCoolDown({ on: next }),
    meta: { invalidates: [EMBEDDING_COOL_DOWN_KEY] },
  });
  const checked = save.isPending && save.variables !== undefined ? save.variables : on;
  return (
    <div className="flex items-start justify-between gap-4 rounded-lg border border-base-content/10 p-3">
      <label htmlFor="embedding-cool-down" className="flex flex-col gap-0.5 text-sm">
        <span>Cool down between embeds</span>
        <span className="text-xs text-muted-foreground">
          The model runs on your processor. With this on, background indexing pauses after each
          item, and pauses longer when the CPU runs hot, so the machine stays cool and quiet. Turn
          it off to index faster, at full load. Re-index always runs at full speed.
        </span>
      </label>
      <Switch
        id="embedding-cool-down"
        checked={checked}
        onCheckedChange={(next) => save.mutate(next)}
        data-test="embedding-cool-down"
      />
    </div>
  );
}
