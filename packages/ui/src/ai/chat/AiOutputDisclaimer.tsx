import { cn } from "../../lib/utils";

const TERMS_URL = "https://crafted.tigawanna.vip/terms";

type AiOutputDisclaimerProps = {
  className?: string;
};

export function AiOutputDisclaimer({ className }: AiOutputDisclaimerProps) {
  return (
    <p
      className={cn("text-[10px] leading-snug text-pretty text-muted-foreground/55", className)}
      data-test="ai-output-disclaimer"
    >
      AI can invent facts or change wording. Check every suggestion against your own records before
      you use it.{" "}
      {/* Absolute and in a new tab: desktop has no /terms route, and an open chat shouldn't be left. */}
      <a
        href={TERMS_URL}
        target="_blank"
        rel="noreferrer"
        className="underline underline-offset-2 hover:text-muted-foreground"
      >
        Terms
      </a>
    </p>
  );
}
