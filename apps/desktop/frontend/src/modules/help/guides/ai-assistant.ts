import type { HelpGuide } from "../types";

export const aiAssistant: HelpGuide = {
  slug: "ai-assistant",
  name: "AI assistant",
  summary: "Use your own OpenRouter key to tailor, rewrite and analyse.",
  whatItIs:
    "Cravfted's assistant runs with your own OpenRouter key, which stays on this device. There is a dashboard assistant (the button in the corner) and an AI tab inside every résumé. Assistant skills let you save instructions you use often.",
  goodFor: [
    "Tailoring a résumé to a job",
    "Rewriting a summary or tightening bullets",
    "Drafting cover letters and application answers",
  ],
  openPath: "/settings",
  workflows: [
    {
      title: "Set up the assistant",
      summary: "One key for both assistants.",
      steps: [
        { title: "Get a key", detail: "Create an API key at openrouter.ai." },
        { title: "Add it", detail: "Settings → AI assistants. Paste the key and pick a model." },
        { title: "Try it", detail: "Open a résumé's AI tab and type / to see the commands." },
      ],
    },
    {
      title: "Use slash commands",
      summary: "Common jobs in one word.",
      steps: [
        { title: "/tailor", detail: "Tailor the résumé to its attached job." },
        { title: "/fit-analysis", detail: "See how well the résumé matches the job." },
        { title: "/rewrite-summary and /improve-bullets", detail: "Tighten the wording." },
        { title: "/cover-letter and /answer-questions", detail: "Draft letters and answers." },
      ],
    },
  ],
  tips: ["Save your own instructions as an Assistant skill and set one as the default."],
};
