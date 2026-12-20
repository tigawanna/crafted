/* Stop, pause or resume background indexing. Used in the status bar's task
   popover and on Settings → Embeddings → Index, so both offer the same
   choices. State comes back through the embeddings:index event, so these
   buttons need no query invalidation. */
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatUntil } from "@/modules/background-tasks/background-tasks";
import { embeddingsClient, type IndexStatus } from "@/modules/embeddings/embeddings-client";
import { ChevronDown, Pause, Play, Square } from "lucide-react";

/** Minutes offered by "Pause for"; Go caps a pause at 8 hours (MaxPause). */
export const PAUSE_CHOICES = [
  { minutes: 15, label: "15 minutes" },
  { minutes: 30, label: "30 minutes" },
  { minutes: 60, label: "1 hour" },
  { minutes: 240, label: "4 hours" },
] as const;

export function isPaused({ status }: { status: IndexStatus | undefined }) {
  return (status?.pausedUntil ?? 0) > Date.now();
}

export function PauseMenu({ size = "sm" }: { size?: "sm" | "xs" }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size={size} data-test="indexing-pause">
          <Pause className="size-3.5" aria-hidden />
          Pause
          <ChevronDown className="size-3 opacity-60" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          Hold background indexing for
        </DropdownMenuLabel>
        {PAUSE_CHOICES.map((choice) => (
          <DropdownMenuItem
            key={choice.minutes}
            onSelect={() => void embeddingsClient.pauseIndexing({ minutes: choice.minutes })}
          >
            {choice.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The buttons for the current state: paused (Resume), or Stop and Pause. */
export function IndexingControls({
  status,
  size = "sm",
}: {
  status: IndexStatus | undefined;
  size?: "sm" | "xs";
}) {
  if (isPaused({ status })) {
    return (
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground">
          Paused until {formatUntil({ ms: status?.pausedUntil ?? 0 })}
        </span>
        <Button
          variant="outline"
          size={size}
          onClick={() => void embeddingsClient.resumeIndexing()}
          data-test="indexing-resume"
        >
          <Play className="size-3.5" aria-hidden />
          Resume
        </Button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-1">
      {/* Always rendered (disabled when idle) so the row does not reflow each
          time a pass starts or ends. */}
      <Button
        variant="ghost"
        size={size}
        disabled={status?.running !== true}
        onClick={() => void embeddingsClient.cancelIndexing()}
        title="Stop this pass. The next edit or start picks up the rest."
        data-test="indexing-stop"
      >
        <Square className="size-3.5" aria-hidden />
        Stop
      </Button>
      <PauseMenu size={size} />
    </div>
  );
}
