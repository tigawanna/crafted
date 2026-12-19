/* What CraVfted is, in words for people who just installed it or landed on
   the site without knowing. One copy for every host: the desktop's
   Settings → About reads it, and the web app can too. Plain data only (no
   icons or React), so any host can render it its own way; hosts pick an
   icon per highlight by its `id`. */
import { APP_NAME } from "./brand";

export type ProductHighlight = {
  /** Stable key a host maps to its own icon. */
  id: "graph" | "tailored" | "answers" | "local";
  title: string;
  body: string;
};

export const PRODUCT_ABOUT = {
  name: APP_NAME,
  tagline: "A harness for your career.",
  summary:
    "CraVfted keeps everything about your working life in one place: every role, project, bullet, talk and answer you have written. When you apply for a job, it gives a language model only the parts that matter, so each new resume is true to the whole of your experience, not just what made it onto your last one.",
  problem:
    "Most careers live in a pile of finished PDFs. You can paste them all into a chat and work from there, until the context window runs out. Even then, the model only sees what happened to fit on a resume.",
  highlights: [
    {
      id: "graph",
      title: "One graph of your experience",
      body: "Roles, projects, bullets, education, talks and skills are kept once, as connected data, instead of copied across a dozen files.",
    },
    {
      id: "tailored",
      title: "Resumes faithful to what you did",
      body: "Pick what is most relevant to a role and hand the model just that. It writes from your real history and spends fewer tokens doing it.",
    },
    {
      id: "answers",
      title: "Application answers, kept",
      body: "Job platforms ask more questions every year. The answers never fit on a resume but keep coming back: write them once, reuse them, and hand them to an AI agent so it applies the way you would.",
    },
    {
      id: "local",
      title: "Yours, on this device",
      body: "Your library works offline and syncs when you sign in. Search by meaning runs on this computer.",
    },
  ] satisfies ProductHighlight[],
};
