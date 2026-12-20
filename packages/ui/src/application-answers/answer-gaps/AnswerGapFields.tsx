import { parseAnswerGaps, type AnswerGap } from "@repo/isomorphic/agentic/answer-gaps/answer-gaps";
import { Check } from "lucide-react";
import { useState } from "react";
import { Button } from "../../ui/button";
import { Input } from "../../ui/input";

type FillGap = (input: { index: number; value: string }) => void;

/**
 * A stable key per gap: its text plus how many identical gaps come before it.
 * Filling one gap shifts the indexes of the rest, but not their keys, so text
 * typed into a later row survives filling an earlier one.
 */
function gapKeys({ gaps }: { gaps: AnswerGap[] }) {
  const seen = new Map<string, number>();
  return gaps.map((gap) => {
    const nth = seen.get(gap.text) ?? 0;
    seen.set(gap.text, nth + 1);
    return `${gap.text}#${nth}`;
  });
}

function AnswerGapRow({ gap, onFill }: { gap: AnswerGap; onFill: FillGap }) {
  const [value, setValue] = useState("");
  const filled = value.trim();
  const hint = gap.hint || "Missing detail";

  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!filled) return;
        onFill({ index: gap.index, value: filled });
        setValue("");
      }}
      data-test="application-answer-gap"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-muted-foreground text-xs leading-5">{hint}</span>
        <Input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="Type the detail, then press Enter"
          aria-label={`Fill in: ${hint}`}
          data-test="application-answer-gap-input"
        />
      </div>
      <Button
        type="submit"
        variant="outline"
        size="icon"
        className="shrink-0"
        disabled={!filled}
        aria-label="Fill in this gap"
        data-test="application-answer-gap-fill"
      >
        <Check className="size-4" />
      </Button>
    </form>
  );
}

/** One fill-in row per `[[...]]` gap in the answer, in order. Renders nothing without gaps. */
export function AnswerGapFields({ answer, onFill }: { answer: string; onFill: FillGap }) {
  const gaps = parseAnswerGaps({ answer });
  if (gaps.length === 0) return null;
  const keys = gapKeys({ gaps });

  return (
    <section
      className="border-warning/40 flex flex-col gap-2 rounded-md border border-dashed p-2"
      aria-label="Details to fill in"
      data-test="application-answer-gaps"
    >
      {gaps.map((gap, i) => (
        <AnswerGapRow key={keys[i]} gap={gap} onFill={onFill} />
      ))}
    </section>
  );
}
