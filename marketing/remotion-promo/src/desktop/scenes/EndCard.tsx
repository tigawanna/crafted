import type React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Background, LogoMark } from "../../components";
import { clamp, colors, ease, fonts } from "../../theme";

// From docs/desktop.md and the README's stack table.
const stack = [
  "Go + Wails v3",
  "SQLite",
  "event-sourced-go",
  "EmbeddingGemma 2 on LiteRT",
  "MCP",
  "React 19",
];

export const EndCard: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const logo = spring({ frame: frame - 2, fps, config: { damping: 15 } });
  const name = interpolate(frame, [8, 26], [0, 1], { ...clamp, easing: ease.out });
  const platforms = interpolate(frame, [64, 82], [0, 1], { ...clamp, easing: ease.out });

  return (
    <Background>
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 30 }}>
          <div style={{ scale: String(logo) }}>
            <LogoMark size={150} />
          </div>
          <div
            style={{
              fontFamily: fonts.serif,
              fontSize: 120,
              letterSpacing: "-0.01em",
              opacity: name,
              translate: `0 ${(1 - name) * 20}px`,
            }}
          >
            CraVfted <span style={{ color: colors.primary }}>desktop</span>
          </div>
        </div>
        <div style={{ marginTop: 30, fontSize: 38, color: colors.muted, opacity: name }}>
          Your library on your machine. Found by meaning. Open to your agents.
        </div>

        <div
          style={{
            marginTop: 70,
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: 16,
            maxWidth: 1800,
          }}
        >
          {stack.map((item, i) => {
            const p = interpolate(frame, [28 + i * 4, 44 + i * 4], [0, 1], {
              ...clamp,
              easing: ease.out,
            });
            return (
              <div
                key={item}
                style={{
                  padding: "12px 22px",
                  borderRadius: 999,
                  border: `1px solid ${colors.borderStrong}`,
                  backgroundColor: colors.card,
                  fontSize: 28,
                  fontWeight: 500,
                  opacity: p,
                  translate: `0 ${(1 - p) * 20}px`,
                }}
              >
                {item}
              </div>
            );
          })}
        </div>

        <div
          style={{
            marginTop: 70,
            fontSize: 40,
            fontWeight: 600,
            color: colors.primary,
            opacity: platforms,
            translate: `0 ${(1 - platforms) * 16}px`,
          }}
        >
          Linux · Windows · macOS
        </div>
      </div>
    </Background>
  );
};
