import type React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Background, LogoMark } from "../../components";
import { clamp, colors, ease, fonts } from "../../theme";

export const Title: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const logo = spring({ frame: frame - 2, fps, config: { damping: 13, mass: 0.8 } });
  const name = interpolate(frame, [10, 30], [0, 1], { ...clamp, easing: ease.out });
  const tag = spring({ frame: frame - 24, fps, config: { damping: 14 } });
  const line = interpolate(frame, [30, 50], [0, 1], { ...clamp, easing: ease.out });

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
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <div style={{ scale: String(logo), rotate: `${(1 - logo) * -16}deg` }}>
            <LogoMark size={190} />
          </div>
          <div
            style={{
              fontFamily: fonts.serif,
              fontSize: 144,
              letterSpacing: "-0.01em",
              opacity: name,
              clipPath: `inset(0 ${(1 - name) * 100}% 0 0)`,
            }}
          >
            CraVfted
          </div>
          <div
            style={{
              marginLeft: 8,
              padding: "10px 24px",
              borderRadius: 999,
              border: `2px solid ${colors.primary}`,
              color: colors.primary,
              fontSize: 40,
              fontWeight: 600,
              scale: String(tag),
              opacity: tag,
            }}
          >
            desktop
          </div>
        </div>
        <div
          style={{
            marginTop: 34,
            fontSize: 44,
            color: colors.muted,
            opacity: line,
            translate: `0 ${(1 - line) * 18}px`,
          }}
        >
          Local-first. Searchable by meaning. Open to your agents.
        </div>
      </div>
    </Background>
  );
};
