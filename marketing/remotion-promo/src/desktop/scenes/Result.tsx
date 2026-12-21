import type React from "react";
import { Background, Caption, SampleNote } from "../../components";
import { Ring, ScreenshotZoom, TopScrim } from "../../zoom";

/** The résumé the agent saved, open in the app with its job attached. */
export const Result: React.FC = () => (
  <Background>
    <ScreenshotZoom
      src="desktop/resume-edit"
      focus={{ x: 840, y: 620 }}
      target={{ x: 960, y: 680 }}
      scale={[0.86, 1.25]}
      from={4}
      to={60}
    >
      <Ring rect={{ x: 463, y: 423, w: 768, h: 44 }} showAt={62} hideAt={120} />
      <Ring rect={{ x: 464, y: 701, w: 755, h: 120 }} showAt={110} pulseAt={116} />
    </ScreenshotZoom>
    <TopScrim />
    <div style={{ position: "absolute", left: 120, top: 64 }}>
      <Caption
        title="Saved, checked, and already in the app."
        sub="The résumé is linked to the job and built from the bullets the search found."
        delay={10}
        width={1680}
        size={64}
      />
    </div>
    <SampleNote />
  </Background>
);
