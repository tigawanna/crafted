import type React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { Background, Caption, SampleNote } from "../components";
import { tailoringDiff } from "../data";
import { clamp, colors, ease, fonts } from "../theme";

const lineAt = (i: number) => 30 + i * 9;

const tone = {
  " ": { color: colors.muted, background: "transparent", gutter: colors.subtle },
  "-": {
    color: colors.destructive,
    background: colors.destructiveSoft,
    gutter: colors.destructive,
  },
  "+": { color: colors.primary, background: colors.primarySoft, gutter: colors.primary },
} as const;

export const Diff: React.FC = () => {
  const frame = useCurrentFrame();
  const cardIn = interpolate(frame, [12, 30], [0, 1], { ...clamp, easing: ease.out });

  return (
    <Background>
      <div style={{ position: "absolute", left: 120, top: 96 }}>
        <Caption
          title="Paste back what it returns."
          sub="Same schema in, same schema out. Nothing to reformat."
          width={1600}
          size={76}
        />
      </div>
      <div
        style={{
          position: "absolute",
          left: 120,
          right: 120,
          top: 380,
          padding: "26px 0",
          borderRadius: 20,
          backgroundColor: "#0b0f0c",
          border: `1px solid ${colors.border}`,
          fontFamily: fonts.mono,
          fontSize: 25,
          lineHeight: 1.7,
          opacity: cardIn,
          translate: `0 ${(1 - cardIn) * 30}px`,
        }}
      >
        <div style={{ padding: "0 34px 12px", fontSize: 20, color: colors.subtle }}>
          LLM reply · tailored for a payments backend role
        </div>
        {tailoringDiff.map((line, i) => {
          const p = interpolate(frame, [lineAt(i), lineAt(i) + 12], [0, 1], {
            ...clamp,
            easing: ease.out,
          });
          const t = tone[line.sign];
          return (
            <div
              key={`${line.sign}${line.text}`}
              style={{
                display: "flex",
                gap: 20,
                padding: "0 34px",
                color: t.color,
                backgroundColor: t.background,
                opacity: p,
                translate: `${(1 - p) * -24}px 0`,
                textDecoration: line.sign === "-" ? "line-through" : "none",
                textDecorationColor: "rgb(240 68 56 / 60%)",
                whiteSpace: "pre",
              }}
            >
              <span style={{ color: t.gutter, width: 16, textDecoration: "none" }}>
                {line.sign}
              </span>
              <span>{line.text}</span>
            </div>
          );
        })}
      </div>
      <SampleNote />
    </Background>
  );
};
