import { LandingContext } from "./LandingContext";
import { LandingDesktop } from "./LandingDesktop";
import { LandingFaq } from "./LandingFaq";
import { LandingFinalCta } from "./LandingFinalCta";
import { LandingFooter } from "./LandingFooter";
import { LandingGraph } from "./LandingGraph";
import { LandingGovern } from "./LandingGovern";
import { LandingHero } from "./hero/LandingHero";
import { LandingNavbar } from "./LandingNavbar";
import { LandingPricing } from "./LandingPricing";
import { LandingProblem } from "./LandingProblem";

export function LandingPage() {
  return (
    <div data-test="landing-page" className="landing min-h-dvh bg-base-100">
      <LandingNavbar />
      <main>
        <LandingHero />
        <LandingProblem />
        <LandingGraph />
        {/* The workbench editor now lives in the hero. */}
        <LandingContext />
        <LandingGovern />
        <LandingDesktop />
        <LandingPricing />
        <LandingFaq />
        <LandingFinalCta />
      </main>
      <LandingFooter />
    </div>
  );
}
