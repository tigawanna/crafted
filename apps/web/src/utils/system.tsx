import { WhiskersIcon } from "@/components/icon/WhiskersIcon";
import { APP_NAME, APP_WORDMARK } from "@repo/isomorphic/brand";

const contactEmail = "denniskinuthiawaweru@gmail.com";

declare const __SITE_URL__: string | undefined;

const siteUrl =
  typeof __SITE_URL__ === "string" && __SITE_URL__.length > 0
    ? __SITE_URL__
    : "https://crafted.tigawanna.vip";

export const AppConfig = {
  name: APP_NAME,
  wordmark: APP_WORDMARK,
  url: siteUrl,
  brief:
    "Turn your résumé into JSON, tailor it with any LLM using a job description, and export a clean PDF—without pasting prose back into a doc.",
  description:
    "A free résumé builder for developers. Keep your history as structured JSON, tailor it to a posting, and export an ATS-friendly PDF.",
  logo: {
    src: "/logo.png",
    alt: "CraVfted",
    href: "/",
  },
  icon: WhiskersIcon,
  themeStorageKey: "cravfted.theme",
  email: contactEmail,
  links: {
    mail: `mailto:${contactEmail}`,
    github: "https://github.com/tigawanna/cravfted",
    twitter: "https://twitter.com/tigawanna",
  },
};
