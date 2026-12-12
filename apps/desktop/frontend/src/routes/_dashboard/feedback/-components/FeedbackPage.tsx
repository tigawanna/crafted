/* Feedback opens a prefilled GitHub issue in the browser. Nothing leaves the
   app until the person reviews and submits it on GitHub. */
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { openExternal } from "@/modules/desktop-shell/open-external";
import {
  buildIssueUrl,
  FEEDBACK_KINDS,
  FEEDBACK_REPO_URL,
  type FeedbackKind,
} from "@/modules/feedback/issue-url";
import { ExternalLink } from "lucide-react";
import { useState } from "react";

function systemInfo(): string[] {
  return [
    `Platform: ${navigator.platform || "unknown"}`,
    `Window: ${window.innerWidth}×${window.innerHeight}`,
    `Language: ${navigator.language}`,
  ];
}

export function FeedbackPage() {
  const [kind, setKind] = useState<FeedbackKind>("bug");
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [includeSystem, setIncludeSystem] = useState(true);

  function submit() {
    const url = buildIssueUrl({
      draft: { kind, title, details, systemInfo: includeSystem ? systemInfo() : [] },
    });
    openExternal({ url });
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4" data-test="desktop-feedback-page">
      <header>
        <h1 className="text-2xl font-semibold">Send feedback</h1>
        <p className="text-sm text-base-content/70">
          This opens a GitHub issue in your browser with what you write here. You can review it
          before posting.
        </p>
      </header>
      <form
        className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">What kind of feedback?</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup">
            {FEEDBACK_KINDS.map((entry) => (
              <Button
                key={entry.value}
                type="button"
                size="sm"
                role="radio"
                aria-checked={kind === entry.value}
                variant={kind === entry.value ? "default" : "outline"}
                onClick={() => setKind(entry.value)}
                data-test={`desktop-feedback-kind-${entry.value}`}
              >
                {entry.label}
              </Button>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-2">
          <Label htmlFor="feedback-title">Title</Label>
          <Input
            id="feedback-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="A short summary"
            data-test="desktop-feedback-title"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="feedback-details">Details</Label>
          <Textarea
            id="feedback-details"
            rows={6}
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            placeholder="What happened, what you expected, or what you'd like to see"
            data-test="desktop-feedback-details"
          />
        </div>
        <div className="flex items-center gap-2">
          <Switch id="feedback-system" checked={includeSystem} onCheckedChange={setIncludeSystem} />
          <Label htmlFor="feedback-system" className="font-normal">
            Include platform, window size and language
          </Label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            className="text-xs text-base-content/60 hover:underline"
            onClick={() => openExternal({ url: `${FEEDBACK_REPO_URL}/issues` })}
          >
            See existing issues
          </button>
          <Button type="submit" data-test="desktop-feedback-submit">
            Open in GitHub
            <ExternalLink className="size-3.5" aria-hidden />
          </Button>
        </div>
      </form>
    </div>
  );
}
