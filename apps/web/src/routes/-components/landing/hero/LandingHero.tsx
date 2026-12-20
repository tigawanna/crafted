import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useRef } from "react";

import { BRAND } from "../content";
// import { CareerGraph } from "../CareerGraph";
import { WorkbenchFrame } from "../LandingWorkbench";
import { Section } from "../primitives";
import { useScrollScale } from "./use-scroll-scale";
import { Reveal } from "../reveal/Reveal";

/**
 * Centered headline, copy and CTAs fill most of the first screen. The editor
 * demo sits just below and peeks over the fold; on large screens it grows from
 * 80% to full size over the first ~¾ screen of scroll.
 *
 * The career graph and the three-step strip are parked (commented out) while
 * we try new hero ideas.
 */
export function LandingHero() {
  const editorRef = useRef<HTMLDivElement>(null);
  useScrollScale({ ref: editorRef });

  return (
    <Section className="relative overflow-hidden" dataTest="landing-hero">
      {/*
      <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-end">
        <CareerGraph className="w-[min(40rem,92%)]" />
      </div>
      */}

      <div className="flex flex-col items-center justify-center gap-8 px-6 pt-20 pb-16 text-center md:px-12 lg:min-h-[calc(82dvh-3.5rem)] lg:pt-16">
        <Reveal>
          <h1 className="font-serif text-6xl leading-[0.95] font-medium tracking-tight text-balance text-base-content md:text-7xl lg:text-8xl xl:text-9xl">
            One career.
            <br />
            <span className="text-primary">A thousand ways</span>
            <br />
            to tell it.
          </h1>
        </Reveal>

        <Reveal delay={120} className="max-w-[52ch]">
          <p className=" text-lg leading-relaxed text-pretty text-muted-foreground md:text-xl">
            A harness for your career and your résumés. {BRAND} keeps your whole history (skills,
            projects, decisions, wins) in one place, and its AI finds what matters for each
            opportunity and tailors the story to fit. Every application builds on the last.
          </p>
        </Reveal>

        <Reveal delay={240} className="flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/dashboard"
            className="group flex items-center gap-2 bg-primary px-6 py-3 font-mono text-sm font-medium text-primary-content transition-opacity hover:opacity-90 active:scale-[0.98]"
          >
            Open the editor
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
          <a
            href="#desktop"
            data-test="landing-hero-try-desktop"
            title="Linux, macOS and Windows"
            className="group flex items-center gap-2 border border-border/60 bg-primary/15 px-6 py-3 font-mono text-sm text-base-content transition-colors hover:border-primary/40 hover:text-primary"
          >
            <span className="bg-primary/10 px-1.5 py-0.5 text-[10px] tracking-[0.2em] text-primary uppercase ring-1 ring-primary/40">
              New
            </span>
            Try the desktop app
          </a>
        </Reveal>

        <Reveal delay={320}>
          <p className="font-mono text-[11px] text-muted-foreground">
            Free for developers · ATS-friendly PDF · MIT licensed · No account required
          </p>
        </Reveal>
      </div>

      <div
        id="workbench"
        className="scroll-mt-20 border-t border-border/50 bg-primary/10 px-3 pt-10 pb-12 md:px-10 md:pt-12 md:pb-16"
      >
        <div
          ref={editorRef}
          className="origin-top lg:transform-[scale(var(--scroll-scale,0.8))] lg:transition-transform lg:duration-150 lg:ease-out"
        >
          <WorkbenchFrame className="max-w-7xl shadow-xl" />
        </div>

        <p className="mx-auto mt-4 max-w-7xl text-center font-mono text-[11px] text-muted-foreground">
          Rough demo. Scripted, no API calls.
        </p>
      </div>

      {/*
      <div className="grid grid-cols-1 divide-y divide-border/50 border-t border-border/50 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {HERO_STEPS.map((item) => (
          <div key={item.step} className="flex items-baseline gap-3 px-5 py-4 md:px-6">
            <span className="font-mono text-xs text-primary">{item.step}</span>
            <span className="font-mono text-[11px] uppercase tracking-[0.15em] text-base-content">
              {item.title}
            </span>
          </div>
        ))}
      </div>
      */}
    </Section>
  );
}
