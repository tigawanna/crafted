import type React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { ClaudeMark } from "../brand";
import { Background, Caption } from "../components";
import { clamp, colors, ease, fonts } from "../theme";
import { Cursor, Ring, ScreenshotZoom, TopScrim } from "../zoom";

const CLICK = 96;

/** What the click opens: claude.ai with the prompt already in the message box. */
const OpenedChat: React.FC = () => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [CLICK + 6, CLICK + 24], [0, 1], { ...clamp, easing: ease.out });
  return (
    <div
      style={{
        position: "absolute",
        right: 150,
        bottom: 110,
        padding: "18px 26px",
        borderRadius: 16,
        backgroundColor: colors.card,
        border: `1px solid ${colors.borderStrong}`,
        boxShadow: "0 24px 60px rgb(0 0 0 / 50%)",
        display: "flex",
        alignItems: "center",
        gap: 18,
        opacity: p,
        translate: `0 ${(1 - p) * 30}px`,
      }}
    >
      <ClaudeMark size={40} />
      <div>
        <div style={{ fontFamily: fonts.mono, fontSize: 24 }}>
          claude.ai/new<span style={{ color: colors.subtle }}>?q=Tailor this résumé…</span>
        </div>
        <div style={{ fontSize: 22, color: colors.muted, marginTop: 4 }}>
          Opens with the 3,050-character prompt filled in
        </div>
      </div>
    </div>
  );
};

export const Prompt: React.FC = () => (
  <Background>
    <ScreenshotZoom
      src="prompt-pasted"
      path="/resumes/…?tab=prompt"
      focus={{ x: 420, y: 550 }}
      target={{ x: 900, y: 660 }}
      scale={[0.86, 1.3]}
      from={4}
      to={64}
    >
      <Ring rect={{ x: 299, y: 533, w: 429, h: 34 }} showAt={58} hideAt={84} />
      <Cursor
        start={{ x: 700, y: 700 }}
        end={{ x: 459, y: 551 }}
        moveFrom={66}
        moveTo={90}
        clickAt={CLICK}
      />
      <Ring rect={{ x: 412, y: 533, w: 94, h: 34 }} showAt={84} pulseAt={CLICK} />
    </ScreenshotZoom>
    <TopScrim />
    <div style={{ position: "absolute", left: 120, top: 64 }}>
      <Caption
        title="Open it in ChatGPT, Claude, Gemini or DeepSeek."
        sub="One click copies the prompt and opens the chat. ChatGPT and Claude start with it already filled in."
        delay={14}
        width={1680}
        size={64}
      />
    </div>
    <OpenedChat />
  </Background>
);
