/* Builds a prefilled GitHub "new issue" link. Feedback goes to the public
   repo's issue tracker: nothing is sent until the person submits it there. */

export const FEEDBACK_REPO_URL = "https://github.com/tigawanna/crafted";

export type FeedbackKind = "bug" | "idea" | "docs";

export const FEEDBACK_KINDS = [
  { value: "bug", label: "Something's broken", issueLabel: "bug" },
  { value: "idea", label: "Idea or request", issueLabel: "enhancement" },
  { value: "docs", label: "Help is unclear", issueLabel: "documentation" },
] as const satisfies ReadonlyArray<{ value: FeedbackKind; label: string; issueLabel: string }>;

export type FeedbackDraft = {
  kind: FeedbackKind;
  title: string;
  details: string;
  /** Lines like "Platform: linux"; left out when empty. */
  systemInfo: string[];
};

export function buildIssueUrl({ draft }: { draft: FeedbackDraft }): string {
  const kind = FEEDBACK_KINDS.find((entry) => entry.value === draft.kind) ?? FEEDBACK_KINDS[0];
  const body = [
    draft.details.trim() || "_No details given._",
    ...(draft.systemInfo.length
      ? ["", "---", "**System**", ...draft.systemInfo.map((line) => `- ${line}`)]
      : []),
    "",
    "_Sent from the Cravfted desktop app._",
  ].join("\n");
  const params = new URLSearchParams({
    title: draft.title.trim() || kind.label,
    body,
    labels: kind.issueLabel,
  });
  return `${FEEDBACK_REPO_URL}/issues/new?${params.toString()}`;
}
