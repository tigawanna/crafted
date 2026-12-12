/* One guide: what it is, what it's good for, and step-by-step workflows. */
import { Button } from "@/components/ui/button";
import type { HelpGuide } from "@/modules/help";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight, Check } from "lucide-react";
import { HelpSection } from "./HelpSection";

export function GuidePage({ guide }: { guide: HelpGuide }) {
  const navigate = useNavigate();
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4" data-test="desktop-help-guide">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            aria-label="All guides"
            onClick={() => void navigate({ to: "/help" })}
          >
            <ArrowLeft className="size-4" aria-hidden />
          </Button>
          <div>
            <h1 className="text-2xl font-semibold">{guide.name}</h1>
            <p className="text-sm text-base-content/70">{guide.summary}</p>
          </div>
        </div>
        {guide.openPath ? (
          <Button size="sm" onClick={() => void navigate({ href: guide.openPath })}>
            Open {guide.name}
            <ArrowUpRight className="size-3.5" aria-hidden />
          </Button>
        ) : null}
      </header>

      <HelpSection eyebrow="Overview" title="What it is">
        <p className="text-sm text-base-content/80">{guide.whatItIs}</p>
        <ul className="grid gap-1.5">
          {guide.goodFor.map((item) => (
            <li key={item} className="flex gap-2 text-sm">
              <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              {item}
            </li>
          ))}
        </ul>
      </HelpSection>

      {guide.workflows.map((workflow) => (
        <HelpSection
          key={workflow.title}
          eyebrow="Workflow"
          title={workflow.title}
          description={workflow.summary}
        >
          <ol className="grid gap-3">
            {workflow.steps.map((step, index) => (
              <li key={step.title} className="flex gap-3 text-sm">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                  {index + 1}
                </span>
                <span className="grid gap-0.5">
                  <strong className="font-medium">{step.title}</strong>
                  <span className="text-base-content/70">{step.detail}</span>
                </span>
              </li>
            ))}
          </ol>
        </HelpSection>
      ))}

      {guide.tips?.length ? (
        <HelpSection eyebrow="Tips" title="Good to know">
          <ul className="grid list-disc gap-1.5 pl-5 text-sm text-base-content/80">
            {guide.tips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </HelpSection>
      ) : null}
    </div>
  );
}
