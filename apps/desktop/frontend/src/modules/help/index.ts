/* Guide order and "Start here" picks. Content is in ./guides and ./faq.ts. */
import { aiAssistant } from "./guides/ai-assistant";
import { coverLetters } from "./guides/cover-letters";
import { gettingStarted } from "./guides/getting-started";
import { jobs } from "./guides/jobs";
import { resumeData } from "./guides/resume-data";
import { resumes } from "./guides/resumes";
import { syncAndBackup } from "./guides/sync-and-backup";
import type { HelpGuide, QuickStart } from "./types";

export { HELP_FAQ } from "./faq";
export type { HelpGuide, HelpQuestion, HelpWorkflow } from "./types";

export const HELP_GUIDES: HelpGuide[] = [
  gettingStarted,
  resumes,
  resumeData,
  jobs,
  coverLetters,
  aiAssistant,
  syncAndBackup,
];

export const QUICK_STARTS: QuickStart[] = [
  { guide: "getting-started", workflow: 0 },
  { guide: "resumes", workflow: 0 },
  { guide: "ai-assistant", workflow: 0 },
  { guide: "sync-and-backup", workflow: 0 },
];

export function getHelpGuide({ slug }: { slug: string }): HelpGuide | undefined {
  return HELP_GUIDES.find((guide) => guide.slug === slug);
}
