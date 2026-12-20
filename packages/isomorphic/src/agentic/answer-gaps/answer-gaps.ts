/**
 * `[[what only you know]]` marks a detail in an application answer that the
 * assistant left for the user to fill in. This is the one parser for that
 * convention: counting, listing and filling gaps all go through it.
 */
const GAP = /\[\[[^\]]*\]\]/g;

export type AnswerGap = {
  /** Position among the answer's gaps, counted from 0. */
  index: number;
  /** The whole marker, brackets included. */
  text: string;
  /** What the marker asks for, without brackets. */
  hint: string;
  /** Offset of the opening `[[` in the answer. */
  start: number;
};

/** Every `[[...]]` gap in the answer, in the order it appears. */
export function parseAnswerGaps({ answer }: { answer: string }): AnswerGap[] {
  return Array.from(answer.matchAll(GAP), (match, index) => ({
    index,
    text: match[0],
    hint: match[0].slice(2, -2).trim(),
    start: match.index,
  }));
}

/**
 * Replaces the gap at `index` (its position among the gaps, not in the text) with
 * `value`. Filling by position keeps two identical gaps apart. Returns the answer
 * unchanged when there is no gap at that position.
 */
export function fillAnswerGap({
  answer,
  index,
  value,
}: {
  answer: string;
  index: number;
  value: string;
}): string {
  const gap = parseAnswerGaps({ answer })[index];
  if (!gap) return answer;
  return answer.slice(0, gap.start) + value + answer.slice(gap.start + gap.text.length);
}
