import type React from "react";
import { Background, Caption } from "../components";
import { Cursor, Ring, ScreenshotZoom, TopScrim } from "../zoom";

export const Review: React.FC = () => (
  <Background>
    <ScreenshotZoom
      src="import-review"
      path="/resumes/…?tab=prompt"
      focus={{ x: 720, y: 450 }}
      target={{ x: 960, y: 655 }}
      scale={[0.9, 1.12]}
      from={4}
      to={60}
    >
      <Ring rect={{ x: 405, y: 474, w: 632, h: 108 }} showAt={56} hideAt={126} />
      <Cursor
        start={{ x: 1180, y: 800 }}
        end={{ x: 975, y: 682 }}
        moveFrom={118}
        moveTo={148}
        clickAt={156}
      />
      <Ring rect={{ x: 912, y: 662, w: 119, h: 35 }} showAt={140} pulseAt={156} />
    </ScreenshotZoom>
    <TopScrim />
    <div style={{ position: "absolute", left: 120, top: 64 }}>
      <Caption
        title="Nothing gets duplicated."
        sub="Entries already in your library are reused. Close matches like NodeJS and Node.js wait for your call."
        delay={14}
        width={1680}
        size={68}
      />
    </div>
  </Background>
);
