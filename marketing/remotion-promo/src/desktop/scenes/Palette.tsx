import type React from "react";
import { interpolate, Sequence, useCurrentFrame } from "remotion";
import { Background, Caption } from "../../components";
import { clamp } from "../../theme";
import { Ring, ScreenshotZoom, TopScrim } from "../../zoom";
import { paletteQuery } from "../data";
import { KeyCap } from "../parts";

const SHOT_AT = 40;

/** Ctrl+K, then the palette's real hits for a query with no shared keywords. */
export const Palette: React.FC = () => {
  const frame = useCurrentFrame();
  const keys = interpolate(frame, [0, 8, SHOT_AT, SHOT_AT + 10], [0, 1, 1, 0], clamp);
  return (
    <Background>
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 30,
          opacity: keys,
          scale: String(0.9 + keys * 0.1),
        }}
      >
        <KeyCap label="Ctrl" pressAt={16} />
        <div style={{ fontSize: 64, opacity: 0.6 }}>+</div>
        <KeyCap label="K" pressAt={20} />
      </div>
      <Sequence from={SHOT_AT} layout="none">
        <ScreenshotZoom
          src="desktop/palette"
          focus={{ x: 720, y: 300 }}
          target={{ x: 960, y: 700 }}
          scale={[0.86, 1.42]}
          from={4}
          to={56}
        >
          <Ring rect={{ x: 389, y: 159, w: 662, h: 31 }} showAt={66} pulseAt={70} />
          <Ring rect={{ x: 389, y: 223, w: 662, h: 31 }} showAt={84} pulseAt={88} />
        </ScreenshotZoom>
        <TopScrim />
        <div style={{ position: "absolute", left: 120, top: 64 }}>
          <Caption
            title="Ctrl+K searches by words and by meaning."
            sub={`“${paletteQuery}” finds the nightly jobs and the on-call alerts.`}
            delay={10}
            width={1680}
            size={64}
          />
        </div>
      </Sequence>
    </Background>
  );
};
