/* Shapes for the in-app Help centre. Content lives in plain data files next to
   this one (see README.md), so editing a guide never means touching UI code. */

export type HelpStep = {
  title: string;
  detail: string;
};

export type HelpWorkflow = {
  title: string;
  summary: string;
  steps: HelpStep[];
};

export type HelpGuide = {
  /** URL segment: /help/<slug>. Changing it breaks links to the guide. */
  slug: string;
  name: string;
  /** One line for the guide card. */
  summary: string;
  /** A short paragraph at the top of the guide. */
  whatItIs: string;
  goodFor: string[];
  /** Where in the app to find it, e.g. "/resumes". Shown as an "Open" button. */
  openPath?: string;
  workflows: HelpWorkflow[];
  tips?: string[];
};

export type HelpQuestion = {
  question: string;
  answer: string;
  /** Optional guide to link to for more detail. */
  guide?: string;
};

/** A "Start here" row: one workflow from one guide. */
export type QuickStart = {
  guide: string;
  workflow: number;
};
