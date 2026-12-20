import { ArrowRight } from "lucide-react";

import { Drawer } from "@/components/ui/hairline";

import { PROBLEM_PAIRS } from "./content";
import { FigureSplit, SectionIntro } from "./primitives";
import { Reveal } from "./reveal/Reveal";

export function LandingProblem() {
  return (
    <FigureSplit
      id="problem"
      tone="primary"
      reverse
      figure={Drawer}
      label="A filing cabinet of three drawers; the pointer pulls one out"
      captionLabel="fig. 02 — drawer"
      intensity={0.65}
    >
      <SectionIntro
        title={
          <>
            Every application starts from scratch.{" "}
            <span className="text-primary">It doesn't have to.</span>
          </>
        }
      >
        <p>Six documents, copy-pasted bullets, each slightly different.</p>
      </SectionIntro>

      <Reveal delay={220}>
        <ul className="mt-8 grid grid-cols-1 gap-x-8 gap-y-0 sm:grid-cols-2">
          {PROBLEM_PAIRS.map((pair) => (
            <li
              key={pair.before}
              className="flex items-center justify-between gap-3 border-b border-border/50 py-3 last:border-b-0 sm:nth-last-2:border-b-0"
            >
              <span className="text-sm text-muted-foreground line-through decoration-border">
                {pair.before}
              </span>
              <ArrowRight className="size-3.5 shrink-0 text-primary" aria-hidden />
              <span className="text-right text-sm font-medium text-base-content">{pair.after}</span>
            </li>
          ))}
        </ul>
      </Reveal>
    </FigureSplit>
  );
}
