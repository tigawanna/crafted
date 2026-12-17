/* The Help centre: common jobs, every guide, and questions people ask. */
import { CatIcon } from "@/components/icon/cat/CatIcon";
import { Button } from "@/components/ui/button";
import { getHelpGuide, HELP_GUIDES, QUICK_STARTS } from "@/modules/help";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, MessageSquareText } from "lucide-react";
import { FaqList } from "./FaqList";
import { HelpSection } from "./HelpSection";

function QuickStarts() {
  return (
    <ol className="grid gap-2">
      {QUICK_STARTS.map((start, index) => {
        const guide = getHelpGuide({ slug: start.guide });
        const workflow = guide?.workflows[start.workflow];
        if (!guide || !workflow) return null;
        return (
          <li key={`${start.guide}-${start.workflow}`}>
            <Link
              to="/help/$slug"
              params={{ slug: guide.slug }}
              className="flex items-center gap-4 rounded-lg border border-base-content/10 px-4 py-3 hover:bg-base-content/5"
            >
              <span className="font-mono text-xs text-base-content/50">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="grid flex-1 gap-0.5">
                <span className="text-xs text-primary">{guide.name}</span>
                <strong className="text-sm font-medium">{workflow.title}</strong>
                <span className="text-xs text-base-content/60">{workflow.summary}</span>
              </span>
              <ArrowRight className="size-4 text-base-content/50" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

export function HelpPage() {
  const navigate = useNavigate();
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4" data-test="desktop-help-page">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">Help</h1>
          <p className="text-sm text-base-content/70">Guides, common jobs and answers</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void navigate({ to: "/whats-new" })}>
            <CatIcon className="size-3.5" aria-hidden />
            What&apos;s new
          </Button>
          <Button variant="outline" size="sm" onClick={() => void navigate({ to: "/feedback" })}>
            <MessageSquareText className="size-3.5" aria-hidden />
            Feedback
          </Button>
        </div>
      </header>

      <HelpSection eyebrow="Start here" title="Common jobs, step by step">
        <QuickStarts />
      </HelpSection>

      <HelpSection eyebrow="Guides" title="How each part works">
        <div className="grid gap-2 sm:grid-cols-2">
          {HELP_GUIDES.map((guide) => (
            <Link
              key={guide.slug}
              to="/help/$slug"
              params={{ slug: guide.slug }}
              className="grid gap-1 rounded-lg border border-base-content/10 p-4 hover:bg-base-content/5"
              data-test="desktop-help-guide-card"
            >
              <strong className="text-sm font-medium">{guide.name}</strong>
              <span className="text-xs text-base-content/60">{guide.summary}</span>
            </Link>
          ))}
        </div>
      </HelpSection>

      <HelpSection eyebrow="FAQ" title="Questions people ask">
        <FaqList />
      </HelpSection>
    </div>
  );
}
