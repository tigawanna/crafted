import type React from "react";
import { Background, Caption, SampleNote } from "../components";
import { ScreenshotZoom, TopScrim } from "../zoom";

export const Pdf: React.FC = () => (
  <Background>
    <ScreenshotZoom
      src="preview-pdf"
      path="/resumes/…?tab=preview"
      focus={{ x: 895, y: 700 }}
      target={{ x: 1000, y: 720 }}
      scale={[0.86, 1.45]}
      from={8}
      to={110}
    />
    <TopScrim />
    <div style={{ position: "absolute", left: 120, top: 64 }}>
      <Caption
        title="Same PDF. Every time."
        sub="The layout is code, rendered with @react-pdf/renderer, so an export never drifts."
        delay={14}
        width={1680}
        size={68}
      />
    </div>
    <SampleNote />
  </Background>
);
