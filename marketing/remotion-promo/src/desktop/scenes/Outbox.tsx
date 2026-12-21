import type React from "react";
import { Background, Caption } from "../../components";
import { Ring, ScreenshotZoom, TopScrim } from "../../zoom";

/** Signed out, every change waits in the outbox as an event. */
export const Outbox: React.FC = () => (
  <Background>
    <ScreenshotZoom
      src="desktop/outbox"
      focus={{ x: 700, y: 300 }}
      target={{ x: 960, y: 640 }}
      scale={[0.86, 1.25]}
      from={4}
      to={56}
    >
      <Ring rect={{ x: 936, y: 94, w: 240, h: 26 }} showAt={58} pulseAt={64} />
      <Ring rect={{ x: 1034, y: 384, w: 78, h: 470 }} showAt={86} />
    </ScreenshotZoom>
    <TopScrim />
    <div style={{ position: "absolute", left: 120, top: 64 }}>
      <Caption
        title="Offline is the normal case."
        sub="Every change waits in the outbox as an event. Sign in, and it syncs every 15 minutes."
        delay={10}
        width={1680}
        size={64}
      />
    </div>
  </Background>
);
