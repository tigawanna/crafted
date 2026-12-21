import type React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { Background, Caption, SampleNote } from "../components";
import { jsonSections } from "../data";
import { clamp, colors, ease, fonts } from "../theme";

const lineAt = (i: number) => 40 + i * 16;

export const Sections: React.FC = () => {
  const frame = useCurrentFrame();
  const codeIn = interpolate(frame, [14, 32], [0, 1], { ...clamp, easing: ease.out });
  const toastIn = interpolate(frame, [168, 186], [0, 1], { ...clamp, easing: ease.out });
  let slot = 0;

  return (
    <Background>
      <div style={{ position: "absolute", left: 120, top: 96 }}>
        <Caption
          title="Your résumé is typed JSON."
          sub="Each section is saved on its own, so the next résumé reuses it instead of retyping it."
          width={1600}
          size={76}
        />
      </div>

      <div
        style={{
          position: "absolute",
          left: 120,
          top: 400,
          width: 860,
          padding: "30px 34px",
          borderRadius: 20,
          backgroundColor: "#0b0f0c",
          border: `1px solid ${colors.border}`,
          fontFamily: fonts.mono,
          fontSize: 25,
          lineHeight: 1.75,
          opacity: codeIn,
          translate: `0 ${(1 - codeIn) * 30}px`,
        }}
      >
        <div style={{ color: colors.subtle }}>{"{"}</div>
        {jsonSections.map((section, i) => {
          const lit = interpolate(frame, [lineAt(i), lineAt(i) + 8], [0, 1], clamp);
          return (
            <div
              key={section.line}
              style={{
                paddingLeft: 30,
                marginLeft: -12,
                borderRadius: 8,
                color: lit > 0.5 && section.record ? colors.primary : colors.foreground,
                backgroundColor: section.record ? `rgb(86 188 125 / ${lit * 0.12})` : "transparent",
              }}
            >
              {section.line}
            </div>
          );
        })}
        <div style={{ color: colors.subtle }}>{"}"}</div>
      </div>

      <div
        style={{
          position: "absolute",
          left: 1060,
          top: 400,
          width: 740,
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        {jsonSections.map((section, i) => {
          if (!section.record) return null;
          slot += 1;
          const p = interpolate(frame, [lineAt(i) + 4, lineAt(i) + 22], [0, 1], {
            ...clamp,
            easing: ease.out,
          });
          return (
            <div
              key={section.record.kind}
              style={{
                padding: "16px 24px",
                borderRadius: 14,
                backgroundColor: colors.card,
                border: `1px solid ${colors.border}`,
                display: "flex",
                alignItems: "center",
                gap: 18,
                opacity: p,
                translate: `${(1 - p) * -90}px 0`,
              }}
            >
              <span style={{ color: colors.primary, fontFamily: fonts.mono, fontSize: 20 }}>
                #{slot}
              </span>
              <span style={{ fontSize: 28, fontWeight: 600 }}>{section.record.kind}</span>
              <span style={{ fontSize: 24, color: colors.muted }}>{section.record.label}</span>
            </div>
          );
        })}
        <div
          style={{
            marginTop: 14,
            fontSize: 26,
            color: colors.muted,
            opacity: toastIn,
            translate: `0 ${(1 - toastIn) * 14}px`,
          }}
        >
          <span style={{ color: colors.foreground, fontWeight: 600 }}>Résumé imported</span> · 16
          new, 0 updated, 0 reused
        </div>
      </div>
      <SampleNote />
    </Background>
  );
};
