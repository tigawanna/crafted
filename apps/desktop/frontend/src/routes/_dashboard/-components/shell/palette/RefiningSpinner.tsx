/* A small spinner at the end of the search box while the query is embedded
   and the results are being re-ranked by meaning. Hover says what it means. */
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { LoaderCircle } from "lucide-react";

export function RefiningSpinner({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className="grid size-6 shrink-0 place-items-center text-muted-foreground"
          role="status"
          aria-label="Finding closer matches by meaning"
          data-test="command-palette-refining"
        >
          <LoaderCircle className="size-4 animate-spin" aria-hidden />
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        Finding closer matches by meaning. The list re-ranks when they are in.
      </TooltipContent>
    </Tooltip>
  );
}
